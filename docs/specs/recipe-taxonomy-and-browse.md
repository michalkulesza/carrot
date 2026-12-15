# Recipe taxonomy and Browse redesign

Status: in progress

Design: "Browse — current design" artboard (list + grid) in the Carrot design canvas (`Mobile - Browse.dc.html`), plus "Filters — F2.2 · Sticky + collapsing" (superseded by the quick-return behaviour below). Follow `apps/mobile/DESIGN.md` (the repo copy is newer than the canvas copy) and `apps/mobile/AGENTS.md`.

## Why

Tags today are free-form `Tag` rows (`services/api/src/api/models.py` `Tag`, M2M `recipe_tags`) with a loose `category` (`meal | protein | carb | cuisine | time | null`). Households can create their own. The result:

- Diet, method and drink tags have no category, so they land in "other" and can't be filtered as groups.
- "Dessert" and "Snack" are meal tags, so there is no dish-type concept (soups, salads, sides…).
- Time is a hand-picked tag (Quick/Medium/Long) instead of being derived from `total_time_minutes`.
- "Asian" and "Mediterranean" are too broad to be useful.
- Filters are matched by tag id, so the same concept can exist as several tags.

## Decisions (agreed with the user)

1. **Fixed slugs only.** Custom household tags and unmapped free tags are **dropped**. There is no "Create tag" anymore.
2. Three phases in this one spec: **(1) backend + shared**, **(2) mobile Browse**, **(3) web**. Each phase must leave the apps building and working.
3. **Pill row order:** `★ Favourites` · `Meal` · `⏱ Time` · `Diet` · `Protein` · `Carb` · `Cuisine` · `Method`.
4. Per-group pills open an **`AppSheet` with multi-select chips** (not native menus).
5. **Dish-type tiles** use the photo of the user's newest recipe of that dish type, with an SF Symbol fallback. A slim-pill version of the row appears in the floating quick-return bar.
6. **Migration:** deterministic rules at startup, then a **resumable Gemini backfill script**.
7. **Tag editor** on recipe detail/edit reuses the same group-chip sheet as Browse (without counts).
8. Labels in **all 7 locales** (en, pl, de, fr, es, it, pt), not just EN/DE.

## Taxonomy

| Group | Key | Cardinality | Filter logic | Slugs (in display order) |
|---|---|---|---|---|
| Dish type | `dish_type` | single (nullable) | equals | breakfast, main, soup, salad, side, dessert, baking, snack, drink, sauce |
| Meal | `meal` | multi | OR | breakfast, lunch, dinner, snack |
| Time | derived | single bucket | cumulative | lte15, lte30, lte60, gt60 |
| Diet | `diet` | multi | **AND** | vegetarian, vegan, gluten-free, dairy-free, low-carb, keto, high-protein |
| Protein | `protein` | multi | OR | chicken, beef, pork, lamb, turkey, fish, seafood, eggs, tofu-tempeh, beans-lentils, none |
| Carb | `carb` | multi | OR | pasta, noodles, rice, potatoes, bread, grains, wraps, none |
| Cuisine | `cuisine` | multi | OR | italian, french, german, spanish, greek, middle-eastern, indian, chinese, japanese, thai, korean, vietnamese, mexican, american |
| Method / style | `method` | multi | OR | baked, grilled, one-pot, air-fryer, slow-cooker, no-cook, comfort-food, meal-prep |
| Favourites | `is_favourite` (existing) | boolean | equals | — |

Rules:

- **Time** is never stored as a tag. It is computed from `total_time_minutes`: `lte15 ≤ 15`, `lte30 ≤ 30`, `lte60 ≤ 60`, `gt60 > 60`. The buckets are cumulative, so a 10-minute recipe matches lte15, lte30 and lte60. A recipe with `total_time_minutes == null` matches no time bucket. `total_time_minutes` is the single prep + cook figure we already store; there are no separate prep or cook fields.
- **Diet implications** are applied by `normalize_taxonomy()` on every write (API save, import, migration, backfill): `vegan ⇒ vegetarian + dairy-free`, `keto ⇒ low-carb`. The client also applies the same function when it builds an edit payload, so the UI shows the implied chips straight away.
- **Breakfast is shared.** `dish_type == breakfast` implies `meal ∋ breakfast` (added by `normalize_taxonomy`). The Breakfast tile matches `dish_type == breakfast OR meal ∋ breakfast`, so both map to the same recipes.
- **`none` is exclusive** in protein and carb. Selecting `none` in an editor clears the other slugs in that group, and selecting another slug removes `none`. `normalize_taxonomy` enforces this too: if both are present, `none` is dropped.
- **Allergy-relevant diet tags** (`gluten-free`, `dairy-free`) are only set automatically when the model's confidence is `high` (see *Auto-tagging*). Otherwise they stay unset, and the user can add them in the tag editor. The vegan ⇒ dairy-free implication still applies, because a vegan recipe is dairy-free by definition.

## Phase 1: backend + shared

### Storage (`services/api`)

Add to `Recipe`, using the existing idempotent `ALTER TABLE … ADD COLUMN IF NOT EXISTS` block in `main.py` lifespan, repeated in `worker.py` where that file repeats ALTERs:

```
dish_type            VARCHAR(20) NULL
meal                 VARCHAR(20)[] NOT NULL DEFAULT '{}'
diet                 VARCHAR(20)[] NOT NULL DEFAULT '{}'
protein              VARCHAR(20)[] NOT NULL DEFAULT '{}'
carb                 VARCHAR(20)[] NOT NULL DEFAULT '{}'
cuisine              VARCHAR(20)[] NOT NULL DEFAULT '{}'
method               VARCHAR(20)[] NOT NULL DEFAULT '{}'
taxonomy_version     SMALLINT NOT NULL DEFAULT 0   -- 0 = rules-only / untagged, 1 = auto-tagged with the v1 prompt
taxonomy_user_edited BOOLEAN NOT NULL DEFAULT FALSE
taxonomy_backfill_attempts SMALLINT NOT NULL DEFAULT 0
```

- Slugs live in `api/taxonomy.py`: the slug tuples, `Literal` types, `normalize_taxonomy(t) -> RecipeTaxonomy` and `time_bucket(minutes)`. Pydantic validates every slug. An unknown slug is a 422 on save and is dropped silently from LLM output.
- `RecipeTaxonomy` Pydantic model with `dish_type: DishType | None`, and lists for the other groups. Lists are deduplicated and ordered by the canonical slug order.
- **Save body:** replace `tag_ids: list[UUID]` with `taxonomy: RecipeTaxonomy | None`. `None` means "leave unchanged". Any save that includes `taxonomy` sets `taxonomy_user_edited = true`.
- **`RecipeOut` / `PublicRecipeOut`:** replace `tags` with `taxonomy: RecipeTaxonomy`. Do not send the time bucket; clients derive it from `total_time_minutes`.
- **Remove:** `routes/tags.py` (and its router in `main.py`), `_set_tags`, `POST/DELETE /recipes/{id}/tags/{tag_id}`, `TagOut`, `TagCreate`, `PublicTagOut`, `_DEFAULT_TAGS`, `_seed_default_tags`, and `Recipe.tags`.
- **Copy paths keep the taxonomy:** `households.py` recipe copy and `public_recipes.py` save-from-share both copy the 7 taxonomy columns. Reset `taxonomy_user_edited` to false on the copy and keep `taxonomy_version`.
- **Embeddings:** `build_embedding_document` puts the taxonomy slugs where `tags` used to be. Bump `document_version` so embeddings re-queue.
- **Showcase:** convert the `tag_names` entries in `showcase_fixture.json` to `taxonomy` objects, and update `showcase.py` and `capture_showcase_snapshot.py`.

### Migration (startup, one-off, idempotent)

Run it inside lifespan, guarded by `to_regclass('recipe_tags') IS NOT NULL`, in one transaction:

1. For each recipe, collect its tags' lower-cased names, from both default and custom tags. A custom tag whose name matches a slug or alias, e.g. a household "Soup", is mapped like a default one.
2. Map them with the table below and write the columns through `normalize_taxonomy`. `taxonomy_version` stays 0.
3. Rename `recipe_tags` → `legacy_recipe_tags` and `tags` → `legacy_tags`. **Do not drop them yet**: the backfill reads them for hints. A later cleanup drops them once the backfill reports `remaining=0` in production; that cleanup is listed under *Rollout*.

| Old tag (name, case-insensitive) | New value |
|---|---|
| meal `dessert` | dish_type `dessert` |
| meal `snack` | dish_type `snack` + meal `snack` |
| meal `breakfast` | meal `breakfast` + dish_type `breakfast` (if no other dish type) |
| meal `lunch` / `dinner` | meal `lunch` / `dinner` (dish type is left for the backfill; a rule can't tell main from soup) |
| `drink` | dish_type `drink` |
| `vegan`, `vegetarian`, `gluten-free`, `dairy-free`, `keto`, `low-carb`, `high-protein` | diet (same slug) |
| `baked`, `grilled`, `one-pot`, `comfort food` | method `baked`, `grilled`, `one-pot`, `comfort-food` |
| protein `chicken`, `beef`, `pork`, `fish`, `seafood`, `turkey`, `eggs` | protein (same slug) |
| protein `tofu` | protein `tofu-tempeh` |
| carb `potatoes`, `rice`, `pasta`, `bread`, `noodles` | carb (same slug) |
| cuisine `italian`, `mexican`, `indian`, `french`, `american` | cuisine (same slug) |
| cuisine `asian`, `mediterranean` | nothing (the backfill re-classifies them using the legacy hint) |
| time `quick` / `medium` / `long` | dropped (time is derived) |
| anything else | dropped |

User-chosen tags carried over by the migration count as user intent, but `taxonomy_user_edited` stays false so the backfill can still fill the **empty** groups.

### Auto-tagging (import + create)

- `gemini.py` enrichment: replace the free-form `tags` / `available_tags` with a structured `taxonomy` output. The response schema uses enums from `api/taxonomy.py`:
  - `dish_type` (one or null), `meal[]`, `protein[]`, `carb[]`, `cuisine[]`, `method[]`.
  - `diet[]` as objects `{slug, confidence: "high" | "medium" | "low"}`. **Keep `gluten-free` and `dairy-free` only when `confidence == "high"`.** Keep the other diet slugs at `medium` or above.
  - Prompt guidance: pick only what clearly applies; `cuisine` must be specific (never "asian"); use `none` for protein/carb only when the dish clearly has none; leave a group empty when unsure.
- `import_worker.py`: delete `_get_tags_and_allergens`'s tag half, the tag-name → Tag mapping and the `_tag_filter` import. Write `normalize_taxonomy(enrichment.taxonomy)` onto the new recipe and set `taxonomy_version = 1`.
- `RecipeExtraction.tags` / `RecipeEnrichment.tags` become `taxonomy: RecipeTaxonomy`.
- **Re-import** (`recipe_reextraction.py`, `reimport_scheduler.py`): if `taxonomy_user_edited`, keep the existing taxonomy; otherwise replace it with the fresh result.
- **Manual create** (New Recipe, write-from-scratch): saves whatever the user picked in the tag editor; no LLM call.

### Backfill (runs automatically in the worker)

The backfill needs no manual step: after a deploy, the worker tags existing recipes on its own.

**Core:** `services/api/src/api/services/taxonomy_backfill.py` with `backfill_batch(session, batch_size) -> BackfillResult(processed, remaining, failed)`. Both the worker loop and the manual script call it.

**Worker loop:** `run_taxonomy_backfill()` is started next to the other loops in `import_worker.run()` (as an `asyncio` task, the same pattern as the existing poll loops).
- **Waits for the migration.** It does nothing while `to_regclass('recipe_tags') IS NOT NULL`, because the API's startup migration hasn't run yet; the API and worker restart at the same time on deploy. It re-checks every 30 s.
- **Low priority.** It claims a small batch (default 10) only when no import jobs are queued or running. It sleeps 5 s between batches. When `remaining = 0` it logs once and checks again every hour (cheap: one `COUNT`), so later stragglers are picked up too.
- **Claims safely.** It claims with `SELECT … FOR UPDATE SKIP LOCKED`, so the manual script and the loop can't process the same recipe twice.
- **Bounded retries.** A new `taxonomy_backfill_attempts SMALLINT NOT NULL DEFAULT 0` column is incremented on each failure. Recipes with `attempts >= 3` are skipped, so a recipe that keeps failing can't burn Gemini calls forever.
- **Kill switch.** The loop only runs when the env var `TAXONOMY_BACKFILL_ENABLED` is true (default `true`), and logs progress (`processed / remaining / failed`) at INFO every batch and to Sentry on failure.

**Manual script:** `services/api/scripts/backfill_recipe_taxonomy.py`, modelled on `backfill_recipe_embeddings.py`. It is kept for `--dry-run` (prints the proposed taxonomy without writing), `--limit`, `--batch-size` (default 50), and `--retry-failed` (resets attempts). Run it inside the worker container: `docker compose -f compose.prod.yml exec worker uv run --no-sync python scripts/backfill_recipe_taxonomy.py`. Add it to the README next to the semantic-search backfill.

**What a batch does:**

- Selects recipes with `taxonomy_version = 0 AND taxonomy_user_edited = false AND taxonomy_backfill_attempts < 3`.
- For each recipe it sends the title, ingredient names, step text (trimmed), `total_time_minutes`, the current taxonomy, and the legacy tag names from `legacy_recipe_tags` / `legacy_tags` (e.g. "asian") as a hint. It uses the same structured taxonomy call as import.
- **Merge rule:** groups that already have values from the migration are kept, and only **empty** groups are filled. The one exception is a cuisine that came from a legacy `asian`/`mediterranean` hint: the model's specific answer is used, constrained to `{chinese, japanese, thai, korean, vietnamese, indian}` for asian and `{italian, greek, spanish, middle-eastern}` for mediterranean. If nothing fits, the cuisine stays empty.
- Writes through `normalize_taxonomy`, sets `taxonomy_version = 1`, and commits per batch, so a crash or restart loses at most one batch and the next run continues where it left off.
- Failed recipes stay at version 0 with `taxonomy_backfill_attempts + 1`.
- A recipe the user edits while it's waiting gets `taxonomy_user_edited = true` and is skipped. Re-check the flag inside the claim, so an edit made between selection and write is never overwritten.

### Shared (`packages/shared`)

New folder `src/taxonomy/`:

- `constants.ts`: slug arrays per group (same order as the API), `DISH_TYPE_TILE_ORDER`, `PILL_GROUP_ORDER = ['time','diet','protein','carb','cuisine','method']`, `SHEET_GROUP_ORDER = ['dishType','meal','time','diet','protein','carb','cuisine','method']`, SF Symbol per dish type (for the tile fallback, consumed by mobile only).
- `types.ts`: `RecipeTaxonomy`, `TimeBucket`, `TaxonomyGroup`, `BrowseFilterState = { dishType: DishType | null; favourite: boolean; time: TimeBucket | null; diet: Set; protein: Set; carb: Set; cuisine: Set; method: Set; meal: Set }`, `EMPTY_FILTERS`.
- `normalize.ts`: the TS twin of `normalize_taxonomy`, plus `timeBucketsFor(minutes)`.
- `filter.ts`, all pure, with no React:
  - `matchesFilters(recipe, state)` implements the spec's filter logic. Groups with nothing selected filter nothing. Diet is AND. Dish type `breakfast` also matches `meal ∋ breakfast`.
  - `facetCounts(recipes, state)`: for every group and slug, the number of results if that slug were **added** to the current selection, with all other active filters applied. For single-select groups (dishType, time) it is the count if that value **replaced** the current one. Compute it in one pass per group: filter by all *other* groups once, then count per slug. Don't run N full filters.
  - `availableGroups(recipes)`: groups and dish types that have at least one value in the library, used to hide pills and tiles.
  - `activeFilterCount(state)`: one per selected chip, plus one each for dish type, time and favourite.
  - `mostRestrictiveFilter(recipes, state)`: the single active filter whose removal yields the most results, used by the empty state.
  - `tileImageFor(recipes, dishType, overrideRecipeId?)` / `tileRecipeFor(...)`: the user's override recipe if it is in the library and has a thumbnail (any dish type), otherwise the newest recipe of that dish type that has a thumbnail.
- `labels.ts`: `taxonomyLabel(t, group, slug)` → `t('taxonomy.<group>.<slug>')`. `pillLabel(t, group, selected)` returns both the joined form (`"Chicken, Fish"`) and the counted form (`"Protein · 3"`). Each client decides which one fits.
- Delete `utils/tagFilters.ts`, `utils/tagUtils.ts`, `hooks/useTags.ts`, and the `listTags` / `createTag` / `addTagToRecipe` / `removeTagFromRecipe` client functions. Remove `Tag` / `TagCategory` / `PublicRecipeTag` from `types.ts`. `SaveRecipe.tag_ids` → `taxonomy?: RecipeTaxonomy`. Remove `'tags'` from the mobile `FOREGROUND_REFRESH_DOMAINS` and from the `['tags']` invalidations (`HouseholdContext`, web `AppShell`).
- Add **vitest** to `packages/shared` (`pnpm --filter @carrot/shared test`) and cover `filter.ts` and `normalize.ts`.

### Translations

- Add `taxonomy.group.<group>` (group names), `taxonomy.<group>.<slug>` (every slug, including `taxonomy.time.lte15`, which reads "≤ 15 min" in EN), and the Browse / editor strings listed under phases 2 and 3. Add them to all 7 locale files.
- Remove the `defaultTags.*` block and the `tags.*` keys that are no longer used (`searchOrCreate`, `createTag`, `creating`, `createTagLabel`, `searchOrCreateTag`, `tags.category.*`, …). Keep any key that is still referenced and verify with grep. Run `pnpm --filter web test:i18n`.

### Phase 1 tests (pytest)

- `normalize_taxonomy`: the implications, `none` exclusivity, dedupe/order, and unknown slugs rejected.
- Migration mapping: the table above, custom tags with slug names, unmapped tags dropped, idempotent on a second run, and the legacy tables renamed.
- Save endpoint: `taxonomy` round-trip, 422 on a bad slug, `taxonomy_user_edited` set, `None` leaves it unchanged.
- Enrichment parsing: low/medium-confidence gluten-free/dairy-free dropped, high kept, unknown slugs dropped.
- Re-import keeps user-edited taxonomy.
- Household copy and save-from-share copy the taxonomy.
- Backfill merge rule, including the asian/mediterranean constraint.
- Backfill loop:
  - idles while `recipe_tags` still exists;
  - yields while import jobs are queued;
  - skips recipes with 3 or more attempts and user-edited recipes, including an edit made mid-batch;
  - honours `TAXONOMY_BACKFILL_ENABLED=false`;
  - `SKIP LOCKED` claim means two concurrent runners never process the same recipe.
- Update the existing tag fixtures in `test_embeddings.py`, `test_gemini_extraction.py`, `test_linked_recipes.py`, `test_slim_recipe_payloads.py` and `test_image_import_v2.py`.

Phase 1 also has to change the mobile and web call sites just enough that both still compile and show taxonomy chips with no filtering regressions. The full UI follows in phases 2 and 3.

## Phase 2: mobile Browse

Work in `apps/mobile/src/screens/BrowseScreen/`. Keep the native tab bar (`NativeTabs`, Browse is a regular tab with the search field stacked in its navigation bar), the native stack header, and the existing semantic search behaviour.

### Layout (top to bottom)

1. **Native header:** the title "Browse" plus a 40px round `control` button that toggles **list ↔ grid**. The icon swaps with a pop (scale 0 → 1 spring, as in the design's `flpop`). The choice is persisted in AsyncStorage under the key `browse-view:v1`, in a new `src/storage/browseView.ts` alongside `recentActivity.ts`.
2. **Static filters + floating quick-return bar.** The full filters (tile row and pill row) are the first part of the list header, above the count line, and scroll away with the list. A mini bar (slim pill row plus the same filter pills) is pinned under the nav bar with no background of its own. It appears when the user scrolls up after the static filters have scrolled out of view, and disappears when scrolling down, when the static filters are visible again, at top bounce, or when the content is shorter than the viewport.
   - **Dish-type tiles row.** The row scrolls horizontally and about 5 tiles are visible.
     - Tile: 96 × 72, with a new `radius.tile = 16` token. The background is `tileImageFor()` with the `imageScrim` gradient, or the dish type's SF Symbol on `palette.tint`. Bottom-left shows the label with the count at the right.
     - Selected state: `palette.action` ring, a 20px orange check badge that pops in, and a scale of 1.0 against 0.97 for the others.
     - Single-select: tapping replaces the selection, and tapping the active tile clears it.
     - An **"All" tile** comes first: quiet outline (white surface, inset 1.5px `dividerStrong` border, orange `square.grid.2x2` icon top-left, ink "All" label and the total library count). Selected tiles (All included) get an outer ring drawn outside the tile (2.5px background gap, then 2px orange) plus the check badge. It is selected when no dish type is active, and tapping it clears the dish-type filter. It has no thumbnail menu and also appears as the first slim pill.
     - Tiles with 0 recipes in the library are hidden.
     - Custom thumbnail: long-press a tile or slim pill for a native context menu (no title) with a single "Change thumbnail…" action (also exposed as an accessibility action). "Change thumbnail…" opens a `SelectionDrawer` picker (recipes of that dish type with a thumbnail first, then "Other recipes"). The choice is synced per user in `UserPreferences.dish_type_tile_overrides` (`PUT /api/preferences/dish-type-tiles/{dish_type}` with `{recipe_id: string | null}`; null clears) and applied optimistically.
   - **Quick-return bar.** The mini bar shows 36px tall solid slim pills (1.5px border, `dividerCard` at rest, `tint` fill with an orange border when selected) with a 26px round thumbnail and the label (the All pill has a white circle with the orange grid icon), above the same filter pills. Visibility is computed in the scroll-handler worklet with an 8pt dead-zone: scrolling up by more than 8pt while scroll distance exceeds the static filter height shows it, scrolling down by more than 8pt hides it, and a distance at or below the static height hides it. Overscroll at the top or bottom is clamped so rubber-banding does not flip it. It animates with a 200ms timing (opacity plus translateY, opacity only with reduce motion), only flips a shared value (state changes only when visibility flips, to toggle touch handling and accessibility), and stays as-is while a filter sheet is open; when the sheet closes the rule is re-evaluated against the last known scroll position (the list may have shrunk behind the sheet), and the bar is reset whenever the list remounts (view switch, search, household switch, loading or error state). While the bar is interactive the static filters are hidden from VoiceOver, and vice versa. Scroll distance is platform-aware: iOS's automatic content inset starts the list at the negative inset, Android at 0.
   - **Pill row** (horizontal scroll), in the agreed order:
     - `Meal`, `⏱ Time`, `Diet`, `Protein`, `Carb`, `Cuisine`, `Method` follow `★ Favourites`; there is no all-groups Filters pill, the per-group sheets replace it.
     - `★ Favourites`: a toggle `FilterPill` with a leading star (outline at rest, filled when active).
     - Each group pill is a `FilterPill` with a chevron. Each label shows its selection: the joined label if it fits within a max width, else `"Protein · 3"`, decided by `onTextLayout` or a measure pass like `PillRow` does. Pills are solid (36 tall, 1px `dividerStrong` border, white surface at rest); an active pill (group has a selection, or Favourites on) turns ink with inverted text. There is no ✕ inside pills: clearing happens in the sheet and via the count line's Clear all.
     - A pill is hidden when `availableGroups()` says that group has no values in the library. Favourites is hidden when there are no favourites.
3. **Count line** (existing `CountLine`): "24 recipes" on the left. On the right, "Clear all" (orange text, only when filters are active) and the **sort** button. Keep the existing native sort menu, moved from the header to this button. Do not build the design's custom sort popover (native-first).
4. **Results**, list or grid.

### Sheets

- **Group sheets** (Meal / Time / Diet / Protein / Carb / Cuisine / Method): each is an `AppSheet` with the group title that lays options out through `TaxonomyOptions`. Changes apply live.
  - **Meal, Method:** choosing tiles.
  - **Time:** a single-choice ladder (`≤15 · ≤30 · ≤60 · 1h+`), with no "Any" option and no `SegmentedControl`. Tapping the selected step clears it.
  - **Diet, Cuisine:** chips; cuisine chips are grouped by region.
  - **Protein, Carb:** a two-column checklist.
  - Each option shows its facet count, and options with 0 results are disabled unless selected.
  - **Shared footer:** "Clear" plus "Show N recipes" (or "No recipes match" at 0), where N is the live match count and updates immediately while the list behind the sheet lags. "Show N recipes" dismisses the sheet. It is a user-approved exception to the no-dismiss-only-button rule in AGENTS.md because it carries the result count; the sheet still closes by backdrop tap or pull-down.
  - **List behind the sheet:** list animations are skipped while a sheet is open and for changes of more than 8 rows. List rendering is deferred with `useDeferredValue` while counts and the footer stay live.
- **Shared chip group component.** Build `TaxonomyChipGroup` in `src/components/taxonomy/`, used by the recipe tag editor. Props: `group`, `selected`, `onToggle`, `counts?` (Browse only), `singleSelect?`. Chips are the existing `Pill` with its `selected` variant, extended with `count?` and `disabled?` props.

### Results

- **List:** `RecipeRow`, matching the artboard: 64px thumbnail with radius 14, title (2 lines), meta "25 min · 600 kcal", and the favourite star. The current design row has **no tag pills**, so add a `showTags` prop (default `true` so other screens don't change) and pass `false` from Browse. Fix `RECIPE_ROW_HEIGHT` / `buildItemLayouts` if the height changes.
- **Grid:** 2 columns, with 12px between columns and 18px between rows, inside the 20px gutter. Reuse `RecipeTile` with a computed `size` (`(width − 40 − 12) / 2`) and add a favourite overlay: optional `isFavourite` / `onToggleFavourite` props that render the existing `FavouriteButton` in a 40px glass circle at the top-right of the photo. Use a `FlatList` with `numColumns={2}`. `numColumns` can't change on a mounted list, so switching view remounts the list via `key`. Keep the scroll offset roughly in place by mapping the first visible index, and crossfade the switch (fade out 120ms, swap, fade in 180ms).
- **Animations** (all through `useMotion()`, so reduce-motion turns them off):
  - Rows and tiles enter with `rowEntering` and leave with `rowExiting`, and reflow with `rowLayout`.
  - The existing `SKIP_EXIT_ANIMATION_THRESHOLD` logic still applies to both views.
  - Opening a recipe uses the existing navigation.
  - Pills that appear or disappear (e.g. Favourites hidden) use `motion.layout` / `fade`.
  - The favourite star pops (scale 1 → 1.2 → 1) with a light haptic.
- **Empty state** (replaces `BrowseEmpty` when filters are active):
  - A warm card with an icon tile and the title "Nothing matches — yet".
  - One removable chip per active filter.
  - A primary button **"Remove ‹label›"**, which removes `mostRestrictiveFilter()` in one tap.
  - A secondary **"Clear all"**.
  - The empty-library state (no recipes at all) stays as it is today.
- **Filter state:** `useBrowseFilters` keeps its session-only `useState` (no persistence) and its Home "See all" preset behaviour. Its shape becomes `BrowseFilterState` plus `sort`. All derived values go through one `useMemo` chain: `filtered` → `facetCounts` → `availableGroups` (library only, memoized on `recipes`).
- **Repeat-tap safety:** tile, chip and pill toggles are idempotent state flips. The favourite toggle keeps the existing `useRecipeActions` optimistic override. Sheet presents are guarded so that a double tap doesn't present twice: check the ref's open state, or ignore taps within 300ms.
- **Haptics:** `selectionHaptic` on chip, segment and tile changes, and `lightHaptic` on pills and buttons. Both already exist in `components/ui/haptics.ts`.

### Recipe detail / edit / new recipe

- Display: in place of `TagsSection` / `LocalTagsSection`, a `TaxonomySection` shows the recipe's taxonomy labels as tint `Pill`s. The order is dish type, meal, diet, protein, carb, cuisine, method, and the time bucket is not shown.
- Edit: a "+ Tag" pill, renamed to "Edit tags", opens a `TaxonomyEditorSheet`. That sheet is an `AppSheet` with one `TaxonomyChipGroup` per group (dish type single-select, no counts) and a hint under Diet: "Only mark gluten-free or dairy-free if you're sure."
  - Changes go through shared `normalize`, so selecting vegan lights up vegetarian and dairy-free.
  - Saving uses the existing recipe save flow (`taxonomy` in the payload). This edit is the "let the user confirm" path for allergy tags.
- Delete `TagPickerModal.tsx`. `SelectionDrawer` stays, because related recipes and meal plan still use it. Update the tags mentions in `DESIGN.md` / `AGENTS.md` (the tags drawer is no longer a `SelectionDrawer`, and the "Create tag" row is gone).
- `HomeScreen/helpers.ts` `isDessertTag` → `recipe.taxonomy.dish_type === 'dessert'`. `CompactRecipeRow`'s category label → the dish-type label.

### Mobile strings

`browse.viewList`, `browse.viewGrid`, `browse.filters`, `browse.favourites`, `browse.timeAny`, `browse.showRecipes` (plural), `browse.noRecipesButton`, `browse.reset`, `browse.clearAll`, `browse.removeFilter` ("Remove {{label}}"), `browse.emptyTitle`, `browse.emptyBody`, `browse.pillCount` ("{{group}} · {{count}}"), `taxonomy.editTags`, `taxonomy.allergyHint`, and accessibility labels for tiles ("{{label}}, {{count}} recipes, selected") and for chip counts. Reuse existing keys where they already exist.

## Phase 3: web

- `pages/RecipesPage/FilterBar`: rebuild it on the shared engine. The layout follows the same order: a dish-type tile row (smaller, with the same photo logic), then `Filters (n)` · `★ Favourites` · Time (a segmented popover) · a group dropdown for each group, all with facet counts and zero-count chips disabled.
  - Reuse `CategoryFilterDropdown` with checkbox rows plus counts.
  - Delete `FilterTagButton` and `TagPills`.
  - The empty state gets the same "Remove ‹most restrictive›" and "Clear all" actions.
- `routing/routeState.ts`: replace `tags=` with `dish`, `fav`, `time`, `diet`, `protein`, `carb`, `cuisine`, `meal`, `method`. Values are comma-separated slugs, validated against the slug lists, and unknown values are dropped.
- `pages/RecipesPage/helpers.ts`: use `matchesFilters`. `RecipeCard`: show taxonomy labels, and clicking a label applies that filter, as tag pills do today.
- `components/TagRow.tsx` → `TaxonomyRow` (display) plus a `TaxonomyEditor` popover with grouped chips (the same groups and normalize behaviour as mobile). Wire it into `RecipeHeroSection`, `EditIdentity`, `RecipeViewLayout` and `AddRecipeModal/EditableRecipeView`.
  - Remove `useRecipeTags.ts` and the `allTags` prop threading in `AppShell`.
  - `RecipeDetailModal/helpers.ts` save builders send `taxonomy`.
  - `PublicRecipeDetailContent` displays `taxonomy`.
- Follow `typescript-react-guidelines.md` if it can be found; it's currently a broken symlink, so ask the user.

## Rollout

0. **Pre-deploy backup in CI (lands first, in its own commit before phase 1).** In `.github/workflows/deploy-api.yml`'s SSH script, after `git pull`/`pull` and **before** `docker compose … up -d`:
   - If the `db` container is running, run `docker compose -f compose.prod.yml exec -T db pg_dump -U platekeeper -Fc platekeeper > /opt/carrot/backups/pre-deploy-$(date +%Y%m%d-%H%M%S).dump`. Create `/opt/carrot/backups` with `mkdir -p`.
   - Keep the newest 5 dumps (`ls -1t /opt/carrot/backups/*.dump | tail -n +6 | xargs -r rm`).
   - `set -e` already fails the deploy if the dump fails, so the migration never runs without a backup.
   - Check free disk space on `myvps` once (`df -h`) against the dump size before relying on 5 copies.
1. **Phase 1** ships API + worker + shared together with minimal client adaptation. Everything after the push is automatic:
   - CI takes the backup (step 0).
   - The API runs the rules migration on startup.
   - The worker notices the migration is done and starts the Gemini backfill in the background.
   - Watch progress with `ssh myvps docker logs -f <worker container> | grep taxonomy`. Once it logs `remaining=0`, spot-check 20 recipes.
   - To pause it, set `TAXONOMY_BACKFILL_ENABLED=false` in `/opt/carrot/.env` and restart the worker.
2. **Phase 2** ships mobile (via EAS update/build).
3. **Phase 3** ships web.
4. **Cleanup** (kept manual on purpose because it deletes data; a separate small commit after the backfill is verified in production): drop `legacy_recipe_tags` and `legacy_tags` with idempotent `DROP TABLE IF EXISTS` lines in lifespan.

Mobile builds released before phase 1 still send `tag_ids` and read `tags`. For one release the API must **ignore** an unknown `tag_ids` in the save body (no 422) keep returning `tags: []` in `RecipeOut`, and keep `GET /api/tags` returning `[]`, so old clients don't crash. Remove both in the cleanup step.

## Out of scope

- Server-side filtering or pagination. Browse keeps filtering the already-loaded recipe list on the client.
- Bundled tile illustrations.
- Any user-defined tags.
