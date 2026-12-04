# Cup conversion with FoodData Central

Status: implemented, awaiting user review (not committed). Decisions made during implementation are under [Implementation decisions](#implementation-decisions).

Supersedes the "never convert cups" rule in [deterministic-unit-variants.md](deterministic-unit-variants.md). Everything else in that spec stays.

## Problem and outcome

Imported recipes keep cup measures unchanged in both the metric and the imperial variant, so metric users see "1 cup flour" or "½ cup butter". Many metric users don't own a measuring cup. Converting a cup to grams depends on the ingredient, so it needs a weight per cup for each ingredient, not a single factor.

Outcome: in Metric mode, cup measures show as ml (liquids, exact) or grams (everything else, approximate, with the original visible). Weights come from USDA FoodData Central (SR Legacy). Ingredient names that aren't linked yet are resolved once with Gemini and cached, and every new link is reported to Sentry for review.

## Decisions

| Area | Decision |
|---|---|
| Unit setting | `unit_system`: `metric` \| `imperial` \| `original` (new). Labels: Metric / US / Original. The stored value stays `imperial`; only the visible label changes from "Imperial" to "US" in all 7 locales. |
| Original mode | Shows the canonical source arrays (`ingredients`, `steps`) untouched. |
| Imperial mode | Unchanged from today. No grams → cups conversion. |
| Metric mode | Existing conversions, plus cup → ml or g as below. |
| tsp / tbsp | Never converted. |
| Liquids (table unit `ml`) | cup → ml, exact apart from rounding; still gets the marker (`volume`). US cup = 236.6 ml by default; 250 ml when the source domain ends in `.au`, `.nz` or `.ca` (including `.com.au` and similar). |
| Cup size for grams | Scale `grams_per_cup` by the same cup size (×250/236.6 for those domains). Imports without a source URL use the US cup. |
| Everything else (table unit `g`) | cup → g, approximate. |
| Marking converted amounts | Every converted ingredient amount, in any mode (Metric or US) and from any conversion (cup → g, cup → ml, g → oz, ml → cup…), shows the ≈ marker box from the design: tapping it opens a sheet with the original and converted amounts. The original amount is no longer written in brackets in the line. See [Converted units marker](#converted-units-marker). |
| Unit per ingredient | The table entry decides ml or g, by how a metric cook measures it (yoghurt and honey are g; milk and oil are ml). |
| No table match | Keep the line as written and send a Sentry warning. |
| Per-recipe override | "Show original units" in the recipe screen's header menu switches that recipe to the canonical arrays. It isn't saved; it resets when the screen closes. Web gets the same action in the recipe view's menu. |
| Where conversion runs | At import, server-side, written into `metric_ingredients` and `metric_steps` as today. The canonical arrays stay untouched, so the original is always kept. |
| Data source | USDA FoodData Central **SR Legacy** (public domain, about 7,800 generic foods with household measures). Branded and Foundation data aren't imported. |

## Data model

New tables, created the way `main.py` already creates and alters tables at startup:

- `fdc_foods`: `fdc_id` (pk), `description`, `food_category`.
- `fdc_portions`: `id`, `fdc_id` (fk), `measure` (e.g. "cup, chopped"), `gram_weight`, `amount`. Only volume measures that resolve to cups are needed, but import all portions so the measure can be picked.
- `ingredient_conversions`: one row per normalised ingredient name.
  - `normalized_name` (unique).
  - `unit` (`ml` | `g`).
  - `grams_per_cup` (null for `ml`).
  - `fdc_id` and `fdc_portion_id` (nullable).
  - `source`: `fdc` | `alias` | `llm_estimate` | `manual`.
  - `verified` (bool, default false).
  - `created_at`.

`alias` means the name was linked to the same FoodData Central entry as an existing row (e.g. "mąka pszenna" → plain flour). Names are normalised as lowercase, accents kept, trimmed, with quantities, units and preparation notes removed by the existing ingredient parser. Dots, apostrophes and hyphens are dropped and single-letter slashes joined, so "AP flour", "a.p. flour" and "A/P flour" all become `ap flour`, and "All-Purpose Flour" becomes `all purpose flour`. Lookups try the exact name first. They then fall back to looser keys, with a trailing metric figure removed ("plain yogurt 110 g") and leading descriptors removed one at a time ("large", "finely", "grated", "fresh", "reduced salt"…), so "large chocolate chips" matches `chocolate chips`. "Cooked" and "dried" are never stripped, because they change the weight.

## Seeding

- Script `services/api/scripts/seed_fdc.py`: downloads the SR Legacy CSV release, loads `food.csv`, `food_portion.csv` and `measure_unit.csv` into `fdc_foods` and `fdc_portions`, and can be run again safely (upsert by id).
- Seed `ingredient_conversions` with a curated starter set of about 150 common recipe ingredients (flours, sugars, butter, oils, dairy, rice and grains, common vegetables, nuts, cheese). Each is linked to its FoodData Central entry and portion, with `source=manual` and `verified=true`, and with English plus the 6 other locale names as alias rows.
- Record the SR Legacy release version used.

## Resolution flow (import time)

For each ingredient line whose parsed unit is `cup`, when building the metric variant:

1. Normalise the name and look it up in `ingredient_conversions`. On a hit, convert.
2. On a miss, resolve it:
   1. Search `fdc_foods` by description (Postgres full-text or trigram) for up to 15 candidates, with their cup portions.
   2. Ask Gemini, with a structured response, for one of:
      - (a) `alias_of`: the existing `ingredient_conversions` row this name means, or
      - (b) a FoodData Central `fdc_id` and `portion_id` from the candidates, plus `unit` (`ml` or `g`), or
      - (c) `estimate`: `unit` and `grams_per_cup`, only when no candidate fits.

      Include the full source line, so "chopped" or "grated" picks the right portion.
   3. Validate the answer: ids must come from the candidates or existing rows; `grams_per_cup` must be within 10–400 g; `unit` must be `ml` or `g`. If it fails, treat it as unresolved.
   4. Insert with `ON CONFLICT (normalized_name) DO NOTHING` and read back, so concurrent imports of the same name are safe. Take a Postgres advisory lock on the normalised name around the Gemini call, so only one resolution runs per name.
3. Report it to Sentry, grouped by normalised name:
   - New `alias` or `fdc` row: **warning**, with the ingredient line, normalised name, chosen entry (FoodData Central description and portion), unit and grams per cup.
   - New `llm_estimate` row: **error**, same fields.
   - Unresolved (no answer, failed check, Gemini error or timeout): **warning**. The line keeps its source wording.
4. Rows are used as soon as they're inserted, whether or not they're verified. Every gram conversion already shows ≈ and the original.

Resolution runs in the import worker before `build_variants`. Give each resolution a timeout of about 10 s; on timeout the line stays as written and reports as unresolved, without failing the import.

Sentry events carry only ingredient text and conversion data, never user data. Use the helpers in `services/monitoring.py`.

## Formatting

- Grams: round to the nearest 5 g from 50 g up and the nearest 1 g below. ml: same rule (so 1 US cup = 236.6 ml shows as 235 ml).
- The variant line holds only the converted amount (`125 g all-purpose flour`); the ≈ marker and the original come from the conversion metadata below, not from the text.
- Keep fractions in the stored original exactly as the source wrote them.
- The existing metric-view cup hint is replaced by the marker sheet. Remove the hint code (`cupHint`, `getImperialCupQty` and their web equivalents) once the marker ships.

## Conversion metadata

Next to each variant array, store a metadata array aligned one-to-one with it: `metric_ingredient_conversions` and `imperial_ingredient_conversions` (JSON, same storage as the variant arrays). Each entry is `null` (amount not converted) or:

- `original_qty` (number) and `original_unit` (as written, e.g. `cup`, `g`).
- `converted_qty` (number) and `converted_unit`.
- `kind`: `weight` | `volume` | `density` | `length` (`length` added for in ↔ cm). `density` means volume became weight (or the reverse) through the ingredient table, so it's a rough guide.
- `cup_ml` (236.6 or 250) when a cup was involved.

Clients scale both quantities by the serving scale, so the sheet always matches the amount shown. Older recipes have no metadata and show no marker until the backfill runs. Steps keep today's text conversion and get no marker (out of scope).

## Converted units marker

Design: the artifact https://claude.ai/artifact/QoRQGAvyX7tzj94kmzCZ1a, page "Mobile - Recipe Details", section "Converted units — ≈ marker" (`#cu-1`), marked as already copied into "Mobile Screens". The design shows metric → US. The same treatment applies to cup → g/ml in Metric mode.

Mobile (recipe detail Ingredients section **and** the Cook Mode Ingredients tab):
- **Marker box:** a converted amount renders as a small tappable box: an orange `≈` followed by the converted amount (e.g. `≈ 14 oz`), with a light warm fill and a thin warm outline, in the amount column where the plain amount normally sits. Use `Pressable` with `hitSlop` to reach 44 pt, a light haptic on tap, and colours via `PlatformColor` or the app's palette, with dark-mode values. Amounts that weren't converted stay plain text.
- **Legend:** add a third item to the existing ingredients legend (next to "Opens a website" and "Opens a recipe in Carrot"): a mini marker box (`≈ oz` in US mode, `≈ g` in Metric mode) plus "Converted to US units" / "Converted to metric units". Show it only when the recipe has at least one converted amount.
- **Sheet:** tapping a box opens a compact sheet, styled like the existing swap sheet. Use a native-stack form sheet with a small detent, not a custom modal. It contains:
  - A title: "Converted from metric" or "Converted from US units".
  - "IN THE ORIGINAL RECIPE": the original amount and ingredient name.
  - "CONVERTED TO US" or "CONVERTED TO METRIC": `≈` plus the converted amount.
  - A note by `kind`:
    - `weight`: "Weight in ounces (1 oz ≈ 28 g), rounded to the nearest ½ oz." (or the grams equivalent in Metric mode).
    - `volume`: "Volume in US cups (1 cup ≈ 240 ml), rounded to the nearest practical measure." (or "1 cup = 250 ml" when `cup_ml` is 250).
    - `density`: "Converted by weight per cup for this ingredient, so it's a rough guide."
  - No Done button on mobile: tapping outside or pulling the sheet down closes it (per `apps/mobile/AGENTS.md`). The sheet is sized to its content. The web popover keeps its close button.
- **Accessibility:** the box's label is "Converted from {original}, tap for details". With "Show original units" on, the box shows the original amount without `≈`, its label is "Original amount {original}, tap for details", and the sheet title becomes "Original amount".

Web (recipe detail ingredient list and cook mode): the same marker box and legend item. Tapping the box (a `button`, keyboard reachable) opens a small popover anchored to it with the same three parts and a close button; Escape and clicking outside close it.

## Clients

- Settings (mobile and web): add the `Original` option to the unit setting. When it's selected, every recipe shows the canonical arrays.
- Recipe detail and cook mode (mobile and web): add a "Show original units" / "Show converted units" action to the header menu. On mobile, use the native header menu. Hide it when the setting is already `original`.
- New strings in all 7 locales: the Original option label, both menu actions, the legend texts, the sheet title variants and section labels, the three notes (plus the 250 ml cup version), Done (web popover only), and both accessibility labels.

## Backfill

Rerun `scripts/backfill_unit_variants.py` once the converter supports cups, so existing recipes get the new metric variants. The backfill must use the table only and never call Gemini; misses during backfill are logged as unresolved.

## Implementation decisions (third pass)

- **Failed-lookup cache:** a separate `ingredient_conversion_failures` table (`normalized_name` pk, `reason`, `retry_after`). Keeping it apart leaves `ingredient_conversions` and its unique-name guarantee untouched.
  - Rejected answers (`alias_not_offered`, `fdc_not_offered`, `invalid_unit`, `grams_out_of_range`) retry after 7 days. Timeouts and Gemini errors retry after 1 hour.
  - Imports skip names with a live entry: no Gemini call, no 10 s wait. The check runs before Gemini and again after taking the advisory lock, so a failure recorded by a concurrent import is respected.
  - The table is consulted only after a miss in `ingredient_conversions` (including the looser fallback keys), so a later curated seed or alias match always wins.
  - Sentry gets the unresolved warning only when this call created the entry or replaced an expired one: once per name per retry window.
  - The backfill only reads `ingredient_conversions` and never calls Gemini.
- **Mobile grocery mode:** while it's on, the ≈ box is inactive (no press, no button role, not separately focusable), so tapping anywhere on the row ticks it. On web the checkbox is its own button beside the marker, so nothing conflicts there.
- **≈ colour on mobile:** a new palette token, `approxMark`, is used for both the box and the legend's mini box. Light `#A9521D` is 4.5:1 on the box fill; dark is unchanged.
- **Settings (mobile):** Units and Look are now tap-to-choose rows ("Units  Metric ›"), using the same action menu as Language and "Week starts on", because the segmented controls didn't fit in several locales. Web Settings already uses Select menus.

## Release

- No manual step. On the first deploy the worker's background bootstrap creates the data: it downloads SR Legacy (~7 MB) from fdc.nal.usda.gov, seeds the tables and backfills existing recipes. The API serves normally meanwhile; until the seed finishes, cup lines in new imports go to the Gemini resolver.
- Later deploys do nothing unless `ingredient_conversions_seed.json`, `SR_LEGACY_RELEASE` or `NORMALIZATION_VERSION` changed. Then the curated rows are upserted and the backfill reruns.
- To watch it: `docker logs <worker>` and look for "Conversion bootstrap finished" or a Sentry `conversion_bootstrap` failure.
- Manual fallback: `uv run --no-sync python scripts/seed_fdc.py`, then `scripts/backfill_unit_variants.py`, in the API container.

## Acceptance criteria

- In Metric mode:
  - "1 cup milk" → "235 ml milk", with a `volume` entry.
  - "1 cup all-purpose flour" → "125 g all-purpose flour", with a `density` conversion entry (original 1 cup).
  - "½ cup butter" → "115 g butter", with a `density` entry.
  - "2 tbsp sugar" is unchanged.
- In Original mode, recipes show the source text exactly.
- An unknown cup ingredient resolves once. A second import of the same name makes no Gemini call.
- Two concurrent imports with the same unknown name create one row and one Sentry event.
- Gemini failure or a value outside the allowed range leaves the line as written and sends an unresolved warning. The import still succeeds.
- "Show original units" switches one recipe without changing the setting.
- Every converted amount on the recipe detail and Cook Mode Ingredients tab (mobile) and on recipe detail and cook mode (web) shows the ≈ box. Tapping it shows the original and converted amounts, scaled to the current servings, and the legend item appears only when something was converted.

## Verification

- Unit tests for the converter: the table lookup, both units, rounding, fractions, the line shape, misses.
- Unit tests for the resolver, with Gemini mocked: the alias, fdc, estimate, rejection and timeout paths, and the conflict path.
- Run the seed script locally and spot-check 20 common ingredients against FoodData Central.
- Do one real import with an unknown cup ingredient and confirm the row and the Sentry event.
- Typecheck mobile and web.

## Implementation decisions

- **Seed data:** SR Legacy release `2018-04` (`FoodData_Central_sr_legacy_food_csv_2018-04.zip`), recorded as `SR_LEGACY_RELEASE` in `api/services/fdc_seed.py` (CLI: `scripts/seed_fdc.py`). Locally this loaded 7,793 foods, 14,449 portions and 162 curated ingredients, which with aliases come to 2,592 `ingredient_conversions` rows. The curated set lives in `src/api/data/ingredient_conversions_seed.json` and includes common US abbreviations and spellings (AP flour, EVOO, confectioners' sugar, packed brown sugar, self-rising flour and similar). Re-seeding inserts new aliases and overwrites `manual` and `alias` rows plus unverified runtime rows, so a curated, verified value replaces an earlier Gemini guess. Verified rows that came from somewhere else are left alone. Alias names in the 6 other locales are unreviewed by native speakers. Chia, poppy seeds, tahini, Medjool dates, gouda, goat cheese and mascarpone are left out (no SR Legacy cup portion or no match).
- **Search:** `pg_trgm` and a trigram GIN index on `fdc_foods.description` are created at startup. Candidates are ranked by `word_similarity`, plus ILIKE word matching, because plain trigram similarity misses short names like "flour".
- **Resolver:** the ~10 s timeout covers the advisory-lock wait, the candidate search and the Gemini call. Gemini runs at temperature 0 with no retry loop inside the timeout. Sentry reasons for unresolved: `alias_not_offered`, `fdc_not_offered`, `invalid_unit`, `grams_out_of_range`, `timeout`, `error:<Type>`.
- **Where it runs:** `services/cup_variants.apply_cup_conversions` runs before `serialize_components` in the import worker, in the re-import path and in `scripts/reimport_recipes.py`.
- **Source-stated metric:** a figure in brackets right after the cup ("1 cup (240 ml) milk") is used as written, with no table lookup.
- **Cup lines no longer block other conversions:** "200 g flour (about 1 1/2 cups)" now converts the grams to oz in US mode.
- **Metadata units:** `original_unit` is the canonical unit (`cup`, `oz`, `g`, `fl oz`…), not the literal source word.
- **Substitutions:** an applied allergen substitute sets the line's conversion entries to `null` and parks them on the flag as `original_conversions` (on the server for auto-substitutes, and in the shared `substituteIngredient` that mobile and web use). Undo puts them back, so the ≈ marker returns. A save whose only ingredient changes are substitution toggles now keeps the client's variant arrays and metadata. Before this change, any swap made the server drop the whole component's variants.
- **After an ingredient edit:** variants and metadata are stored as `null` (as today for variants), so edited lines show the canonical text with no marker.
- **Backfill** (`api/services/unit_variant_backfill.py`, CLI `scripts/backfill_unit_variants.py`): regenerates ingredient variants and metadata for components with no conversion metadata, or with a cup line that is still unconverted. That way new aliases reach existing recipes. `--force` regenerates every component. It reads the table only and never calls Gemini.
- **Automatic seed and backfill on deploy:** the worker starts `conversion_bootstrap.bootstrap_conversions()` as a background task on startup.
  - It waits for the tables, then takes a non-blocking Postgres advisory lock (`pg_try_advisory_lock`) so only one process runs it. It compares a digest of the SR release, the name-normalisation version and the curated seed file against `conversion_seed_state`.
  - Empty `fdc_foods` or `ingredient_conversions`: it downloads SR Legacy, seeds and backfills. Changed digest: it upserts the curated rows only (no download) and backfills. Same digest: it does nothing beyond two cheap queries.
  - The digest is stored only after success. A failure (e.g. the USDA download is unreachable) is logged, reported to Sentry as `conversion_bootstrap`, and retried on the next worker start, and the worker keeps processing imports.
  - It runs in the worker, not the API, because the worker isn't behind Caddy or the deploy's `/healthz` check, so API startup and the health check are untouched. The deploy already restarts the worker on every run, and no new CI secrets or SSH steps are needed.
  - Manual runs remain possible with the two scripts.
- **Notes:** "Rounded to the nearest ½ oz" and "US cups" were dropped from the notes, because US mode keeps today's conversions (0.1 oz precision, ml → fl oz/qt rather than cups). There is one note per kind and direction, `conversion.note*` in the locale files, and the metric volume note names the cup size (≈ 237 ml or 250 ml).
- **"Imperial" label:** now `US` (pl and it "USA", es "EE. UU.", pt "EUA").
- **Mobile sheet:** uses `AppSheet` rather than a native form sheet. Every bottom sheet in the app uses `AppSheet`, including the swap sheet the design references, and `apps/mobile/AGENTS.md` requires it. It is sized to its content and has no Done button, per AGENTS.md: it closes on a backdrop tap or a pull down. Cook Mode wraps its content in its own `BottomSheetModalProvider`, because it is a full-screen modal.
- **Mobile Cook Mode override:** Cook Mode has no header menu. It inherits the recipe screen's "Show original units" state from an in-memory store keyed by recipe id, which is cleared when the recipe screen closes. Cook Mode steps now use the variant for the current mode when its length matches the canonical steps.
- **Web toggle:** the recipe view has no menu, so the toggle is a button in the action row, plus an icon button in the cook mode header. The popover uses HeroUI `Popover`. Adding to the shopping list keeps using the setting's variant, whatever the toggle shows.
- **Legend:** hidden while "Show original units" is on, as well as when the setting is `original`. On mobile the link legend now wraps, so three items fit.
- **Setting `original`:** no markers are shown.

## Open questions

- A manual review screen for unverified rows is out of scope; review happens through Sentry and direct database edits for now.
