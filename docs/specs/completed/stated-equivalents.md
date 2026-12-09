# Source-stated unit equivalents as data, not label text

Status legend: ☐ todo · ◐ in progress · ☑ done

## Context

Imported ingredient lines often carry the author's own metric amount in brackets: "1/2 cup (60ml) butter",
"1 cup (120 g) flour". Today that bracket is part of the ingredient text:

- `_CUP_MEASURE` in `services/api/src/api/services/unit_variants.py` reads it as the stated metric amount.
- When a user edits the amount, the bracket goes stale. Two patches handle that today, and both are
  replaced by this spec:
  - The app scales the bracket text (`scaleBracketedEquivalent` / `stripBracketedEquivalent` in
    `packages/shared/src/utils/ingredientUtils.ts`, used by `IngredientEditSheet`).
  - The server ignores a stale ml bracket (`_STATED_TOLERANCE` in `unit_variants.py`).

The bracket is data the source gave us about that one line: "this ingredient, 1 cup = 120 ml". So it should
be stored as data on the ingredient and removed from the label.

## Decisions (resolved 2026-12-09, with the user)

| Area | Decision |
|---|---|
| Storage | A per-ingredient **stated equivalent**, stored as a ratio per one source unit, in a new parallel component array. The label no longer contains the bracket. |
| Priority | A stated equivalent beats the cup table and the AI lookup for that line: it comes from the author. |
| Import sanity | A **g** bracket is always trusted (density depends on the ingredient). An **ml** bracket on a volume unit is trusted only if it fits a real cup size within 15% (as `_STATED_TOLERANCE` does today). Otherwise it is ignored and the bracket is still removed from the label. |
| Amount edited | Keep the ratio, so the conversion follows the new amount. |
| Unit edited within volume (cup ↔ tbsp ↔ tsp ↔ fl oz ↔ ml) | Keep the ratio, rescaled to the new unit (1 cup = 120 ml → 1 tbsp = 7.5 ml). |
| Unit edited to another kind (cup → g, cup → none or pieces) | Drop the equivalent. |
| Name edited | Keep it while `normalize_ingredient_name` (server) gives the same core ingredient ("butter" → "unsalted butter"). Drop it when the core ingredient differs ("butter" → "oil"). The app mirrors this with a shared helper; the server re-checks on save and wins. |
| Visibility | In the ingredient sheet, under "Displays as": "From recipe: ½ cup = 60 ml", with an × to remove the link. |
| Readers in original units | A line with a stated equivalent shows the existing "≈" conversion chip with the stated amount, so nothing the source said is lost. |
| Existing recipes | A backfill pulls the brackets out of existing recipes. It runs automatically in the background on API startup, once (tracked by the `data_migrations` marker `stated_equivalents_v1`); the script is for dry runs and debugging only. |
| Replaced code | Remove the app's bracket text-scaling (`scaleBracketedEquivalent`, `stripBracketedEquivalent` and the sheet logic around them, with their tests). Keep the server stale-bracket check as a fallback for odd text the parser misses. |
| Old app builds | They see the cleaner label and keep working. The server keeps the equivalent when an old client sends an unchanged line, and handles the array being missing from their payload. |

## Data model

A new optional field on each component (`SaveComponent` in `services/api/src/api/models.py`, the stored
component dicts, and `RecipeComponent` / `SaveComponent` in `packages/shared/src/types.ts`):

```
stated_equivalents: list[StatedEquivalent | null] | null   # parallel to `ingredients`

StatedEquivalent = {
  "per_unit": str,        # canonical source unit the ratio is per, e.g. "cup", "tbsp"
  "amount": float,        # metric amount per ONE per_unit, e.g. 120.0
  "unit": "ml" | "g"
}
```

- `null`, or a missing array, means none. It is kept aligned with `ingredients` wherever that array is
  reordered, filtered or added to. Find every place that keeps `shopping_list_categories` /
  `ingredient_links` aligned, and do the same there.
- Canonical units: use the unit names the parser already produces (`ingredient_parser_v2`) and the app's
  `UNITS` list. Rescaling between volume units uses fixed factors: cup 236.6 ml (or the recipe's
  `cup_ml_for_source`), tbsp 14.79, tsp 4.93, fl oz 29.57, ml 1. A ratio stated against cups is rescaled
  through ml.

## Server

### 1. Parse and strip ☑

New `services/api/src/api/services/stated_equivalents.py`:

- `extract_stated_equivalent(line, cup_ml) -> (clean_line, StatedEquivalent | None)`.
- It reads a bracket directly after the unit: "1/2 cup (60ml) butter", "1/2 cup (60 ml) butter",
  "1 cup (about 120 g) flour". It also reads a bracket directly after the name at the end: "1 cup flour
  (120g)".
- Ratio: `amount / qty` per the canonical unit. Ranges use the first number. With no parsable qty there is
  no equivalent, but the bracket is still removed only if it was consumed.
- It removes the bracket and normalises spaces. It applies the import sanity rule.

### 2. Import ☑

- In `recipe_components.serialize_components` (and anywhere else extracted lines become stored
  `ingredients`), run `extract_stated_equivalent` on each original line.
- Store the clean text in `ingredients`. Also clean `shopping_list_ingredients` when it carries the same
  bracket.
- Fill `stated_equivalents`.
- Variants are built from the clean line plus the equivalent.

### 3. Converter ☑

- `convert_ingredient_with_metadata` and `build_variants` take an optional per-line `StatedEquivalent`
  (thread it through `variant_rebuild.convert_line` too).
- When one is present and the line's unit is `per_unit`, or convertible to it within volume, the metric
  value is `qty × amount`, rescaled when needed. It goes through `_round_metric`, with the unit from the
  equivalent. The conversion entry gets a new field `"source": "recipe"`; other entries get
  `"source": "converter"`. Add it to `IngredientConversion` in shared types.
- The imperial and original variants keep the clean source text. For the "≈" chip in original units,
  build an `original_ingredient_conversions` array (parallel; only lines with an equivalent have an entry,
  the rest are null).
- An equivalent takes priority over the cup table and the AI, and a line with one is never a cup miss.

### 4. Save ☑

In `_reconcile_component_derivatives` / `variant_rebuild`:

- Incoming lines are first run through `extract_stated_equivalent`, so a pasted bracket becomes data too.
- An incoming non-null `stated_equivalents[i]` from a new client is taken as is, after validating its
  shape and unit.
- An old client sends no array. Then, for text-matched unchanged lines, keep the stored equivalent. For
  changed lines, apply the edit rules against the matched-by-position stored line: same unit family and
  same normalised name keeps (rescaled), otherwise drop.
- The server re-applies the name rule even for new clients, and drops an equivalent whose core ingredient
  changed.
- Rebuild variants with the equivalents.

### 5. Preview endpoint ☑

- `POST /api/recipes/unit-preview` accepts an optional `stated_equivalent` in the body and uses it like
  the converter does.
- It returns the conversion with `source`.
- The response also gets `original: { line, conversion } | null`, used for the original-units chip
  preview.

### 6. Backfill ☑

`services/api/src/api/services/stated_equivalent_backfill.py`, run like `unit_variant_backfill.py`:

- For each recipe component, extract brackets from `ingredients` (and `shopping_list_ingredients`).
- Fill `stated_equivalents` and regenerate variants for the changed lines.
- It is idempotent and has a `--dry-run` that prints counts and samples.
- It must not bump `edit_version` or `updated_at`, and it skips recipes that are currently edit-locked.
- It runs automatically in the background on API startup until the `stated_equivalents_v1` marker in the
  `data_migrations` table is set, so nothing is run by hand after deploy. It runs inside the API process, so
  the edit locks are accurate.
- It processes 50 recipes per transaction with a short pause between batches. Each write is
  `UPDATE ... WHERE id = :id AND edit_version = :read_version`: if a save landed since the read, the recipe is
  re-read and retried once, so a live save is never overwritten.
- Locked or conflicting recipes are deferred and retried every ~5 minutes until none are left. Only then is
  the marker set. Shutdown cancels it cleanly; a restart mid-way just runs again (idempotent).
- `scripts/backfill_stated_equivalents.py` stays for `--dry-run` and debugging.

### Tests ☑

- Extraction: all the bracket forms above, ranges, no qty, ml sanity reject, and g always kept.
- Import: clean labels and filled array.
- Converter priority and rescaling: cup → tbsp, and cup with a 250 ml source.
- Save, old-client and new-client paths:
  - an amount edit keeps the equivalent
  - a unit edit within volume rescales it
  - a unit edit to another kind drops it
  - a name refinement keeps it, and a different ingredient drops it
- Array alignment on add, remove and reorder.
- Preview with an equivalent.
- Backfill: idempotent, a dry run changes nothing, and locked recipes are skipped.
- The full suite passes with `PYTHONUTF8=1`.

## Mobile + shared

### 7. Draft and mutators ☑

- `EditComponent` gets `stated_equivalents` (from `buildDraft`). `addIngredient` / `removeIngredient` keep
  it aligned, like `original_qtys`.
- `buildEditRecipeSaveRequest` sends it.
- `useDraftMutators.setIngredient` applies the edit rules client-side with a shared helper,
  `updateStatedEquivalent(prev: StatedEquivalent | null, before: StructuredIngredient, after: StructuredIngredient)`:
  - qty change: keep
  - unit within volume: rescale
  - unit to another kind: drop
  - name core change: drop
- The name rule mirrors the server normaliser simply: lower-case, strip punctuation and descriptor words
  like "unsalted", "melted", "chopped" and "fresh". Keep it conservative: when unsure, keep, and the
  server decides.
- Removing the link sets the entry to null.

### 8. Ingredient sheet ☑

- Remove the bracket text-scaling code and its shared helpers and tests.
- Under "Displays as", when the ingredient has an equivalent, show "From recipe: {qty} {unit} = {amount}
  {unit}". Use the edited qty, localised units, and the same rounding as the chip. Add an × button
  (accessibility label "Remove recipe conversion") that clears it.
- The preview request sends `stated_equivalent`. With an equivalent the preview is computed locally,
  since the ratio is known, and needs no request. The server stays the source of truth on save.
- The existing quantity validation, `?` chip and revert-on-close stay. Revert-on-close also restores the
  ingredient's equivalent from when the sheet opened.

### 9. Read view: original-units chip ☑

- When the unit mode is `original`, `buildIngredientGroups` / `getIngredientConversions` use
  `original_ingredient_conversions`, so lines with a stated equivalent show the "≈" chip.
- The conversion legend and `ConvertedAmountSheet` explain a `source: "recipe"` entry: add a note key
  "From the recipe" (`conversion.fromRecipe`).

### Strings (all 7 locales) ☑

- `recipes.edit.fromRecipe`: "From recipe"
- `recipes.edit.removeRecipeConversion`: "Remove recipe conversion"
- `conversion.fromRecipe`: "From the recipe"

## Edge cases (all must hold)

1. "1/2 cup (60ml) butter": the label is "1/2 cup butter", the equivalent ratio is 120 ml/cup, and metric
   shows 60 ml.
2. An amount edit to 3/4 cup shows 90 ml. Back to 1/2 shows 60 ml.
3. A unit edit cup → tbsp rescales (1 tbsp ≈ 7.5 ml). cup → g drops the link.
4. A name edit "butter" → "unsalted butter" keeps it. "butter" → "olive oil" drops it.
5. × in the sheet removes the link, and the next save converts by table or AI.
6. An ml bracket that fits no cup size: ignored at import, but removed from the label.
7. A g bracket on a volume unit is always kept (density).
8. Lines added, removed or reordered keep the array aligned (client and server).
9. Old app builds: unchanged lines keep their equivalent, and changed lines follow the server rules.
10. Original-units readers see "½ cup butter" with an "≈ 60 ml" chip.
11. Backfill: idempotent, no `edit_version`/`updated_at` bump, skips locked recipes, dry-run safe.
12. A pasted line with a bracket in the editor becomes data on save.
13. Revert-on-close restores qty, name and equivalent.

## Build order

1. ☑ Server: `stated_equivalents.py` + converter + import + save + preview + tests.
2. ☑ Server: backfill script + tests.
3. ☑ Shared types + helpers (`updateStatedEquivalent`, rescale) + tests. Remove the bracket text helpers.
4. ☑ Mobile: draft and mutators, sheet link line, local preview, revert.
5. ☑ Mobile: original-units chip + legend note.
6. ☑ Locales.

## Verification

- `PYTHONUTF8=1 uv run pytest tests -q` in `services/api`.
- `pnpm exec vitest run` in `packages/shared`.
- `pnpm exec tsc --noEmit -p .` in `apps/mobile`.
- On device: an imported Andy Cooks recipe (after the backfill on a local DB). Check edge cases 1–5, 10
  and 13.
