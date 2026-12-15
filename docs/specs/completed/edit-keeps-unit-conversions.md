# Editing a recipe keeps its unit conversions

Status legend: ☐ todo · ◐ in progress · ☑ done

## Context

When a recipe is saved, `_reconcile_component_derivatives` (`services/api/src/api/routes/recipes.py`)
compares each component with what is stored. If **any** ingredient line in a component changed, it sets
all four ingredient variant fields of that component to `None`:

- `metric_ingredients`
- `imperial_ingredients`
- `metric_ingredient_conversions`
- `imperial_ingredient_conversions`

If any step changed, it does the same for `metric_steps` and `imperial_steps`. Readers then see the raw
original text in every unit mode, and nothing regenerates the variants except the manual
`unit_variant_backfill.py` script.

Reported case: a recipe showed "1 cup" as ml for a metric reader. After the cup line was edited, the
whole component lost its conversions.

The editor gives no hint that it shows **original** units, or what a line will look like to readers.

How conversion works (no change to this):

- `unit_variants.py` is deterministic: g/oz/lb, ml/fl oz/qt, cm/in and °C/°F, using regex and
  formulas.
- Cup lines need a per-ingredient conversion. `cup_resolver.resolve_cup_conversions` looks up the
  `ingredient_conversions` table first. Only on a miss, and only when `allow_llm`, does it ask Gemini,
  then it caches the result (failures are cached too).
- `cup_ml_for_source(source_url)` picks the cup size (US 240 ml or metric 250 ml).

## Decisions (resolved 2026-12-09, with the user)

| Area | Decision |
|---|---|
| Source of truth | Users edit the **original** line only. Metric and imperial forms are always derived, never edited separately. |
| Save behaviour | **Rebuild, don't wipe.** Per line: unchanged lines keep their stored variant and conversion entry. Changed or new lines are converted again on the server. Steps work the same per step. |
| Converting during save | Deterministic converter + `ingredient_conversions` table only (`allow_llm=False`), so the save stays fast. |
| Cup ingredient not in the table | The save succeeds with that line unconverted. A background job resolves it with AI (`allow_llm=True`), then fills in the conversion and broadcasts `recipe_changed`. |
| Editor header | An "Original units" caption next to the Ingredients section title **in edit mode**, shown only when the recipe has at least one converted line and the user's unit setting is not `original`. |
| Ingredient sheet | A **"Displays as"** row above the shopping-aisle picker, showing the line in the user's unit system using the existing conversion-chip design. Hidden when nothing converts. |
| Live preview | A server preview endpoint (one converter, so the preview always matches the save). Debounced ~300 ms. Unchanged lines show their stored conversion with no request. |
| AI lookup from the preview | Allowed, after typing settles (~1 s) and with a per-user rate limit. The chip shows **"Converting…"** meanwhile. The result is cached, so the save that follows is a table lookup. |
| Platforms | The server fix covers mobile and web saves. The new editor UI is **mobile only**. |
| Shopping-list text | No change. Editing a line already overwrites its `shopping_list_ingredients` entry with the edited text (`useDraftMutators.setIngredient`). The extractor's tidied shopping text is lost for edited lines only, which is accepted. |

## Server

### 1. Rebuild variants on save ☑

Replace the "set to None" branches in `_reconcile_component_derivatives` with per-line rebuilding.
Put the logic in a new `services/api/src/api/services/variant_rebuild.py` so the route stays thin.

- Match new lines to stored lines **by text**, each stored line claimed once in order. This is the
  same approach as `_carry_line_evidence`, so it handles reordering and duplicate lines.
- A matched line keeps its stored entries from all four ingredient variant fields.
- An unmatched (changed or new) line is converted with `convert_ingredient_with_metadata` for metric
  and imperial. Cup conversions come from `resolve_cup_conversions(cup_lines, allow_llm=False)`, and
  the cup size from `cup_ml_for_source(recipe.source_url)` (US for recipes without a source).
- Swapped lines (`ingredient_flags[i].substitute_applied`): keep the existing
  `_only_substitution_toggles` path unchanged. If the user edits the text of a swapped line, treat it
  as a plain new line: convert it and clear that line's substitution flag (it no longer has an
  "undo").
- Steps: match by text the same way. Unchanged steps keep `metric_steps[i]`/`imperial_steps[i]`, and
  changed or new steps get `convert_step(text, "metric" | "imperial")`.
- Return the set of cup ingredient names that missed the table (for step 2).
- Old app builds still send the stored variants. Rebuilding by text match makes that harmless.

### 2. Background AI lookup for unknown cup ingredients ☑

- After a save that returned misses, queue a job (use the existing worker/background-task pattern; see
  `import_worker.py` and `push.notify_user_in_background`). The job calls
  `resolve_cup_conversions(lines, allow_llm=True)`.
- Then reload the recipe. **If it is edit-locked**, retry after the lock is released, or on the next
  worker tick. Rebuild only the lines whose text still matches the looked-up line.
- This write must **not** bump `edit_version` and must not count as an edit, so an editor never gets a
  "recipe changed" conflict from it. Broadcast `recipe_changed` afterwards.
- If the lookup fails, the line stays unconverted (the failure is already cached by the resolver).

### 3. Preview endpoint ☑

`POST /api/recipes/unit-preview`, authenticated.

- Body: `{ line: string, source_url?: string | null, resolve?: boolean }`.
- Response: `{ status: "converted" | "unchanged" | "pending" | "failed", metric: { line, conversion } | null, imperial: { line, conversion } | null }`.
  - `unchanged`: nothing to convert in either system ("2 eggs", "salt to taste").
  - `pending`: a cup line whose ingredient is not in the table, and `resolve` was false.
  - With `resolve: true`, call `allow_llm=True`. Return `converted`, or `failed` if the AI could not
    resolve it.
- Rate limits (`api/rate_limit.py`): a generous per-user limit for plain previews. A tight per-user
  limit for `resolve: true`, around 20 per 10 minutes. When over the limit, return `pending`, never
  an error the UI has to show.
- Reuse the same conversion function as step 1, so the preview and the save always agree.

### Tests (pytest) ☑

- Unchanged component: variants identical after save.
- One cup line edited: only that line regenerates, and the others keep their stored entries.
- Lines reordered: entries move with their text.
- Duplicate lines: each is matched once.
- Lines deleted, lines added.
- A swapped line edited: converted, flag cleared.
- A step edited: only that step regenerates.
- Cup miss: the save succeeds, the line is unconverted, and the background job fills it in without
  bumping `edit_version`.
- Background job while locked: it defers.
- Preview: converted, unchanged, pending, resolve, rate limit.
- Old-client payload (stored variants sent back): correct result.

## Mobile

### 4. "Original units" caption ☑

- In `EditIngredientsSection`, next to the section title.
- Show it when `hasIngredientConversions(recipe.components, unitSetting)` is true and
  `resolveUnitMode(unitSetting, showOriginalUnits) !== 'original'`.
- Use a caption style, the same tone as the existing section captions.

### 5. "Displays as" row in `IngredientEditSheet` ☑

- Place it above the shopping-aisle picker. Label it "Displays as", followed by the converted line,
  with the converted amount rendered in the existing conversion-chip style (as `IngredientRow` and
  `ConvertedAmount` render it).
- Show the user's unit system only (`resolveUnitMode`). Hide the row when the setting is `original`,
  when the status is `unchanged`, or when the converted line equals the original.
- Data source:
  - If the edited line equals the line it started with, use the stored variant and conversion
    (no request).
  - Otherwise, debounce ~300 ms and call the preview with `resolve: false`.
  - On `pending`, show **"Converting…"**. Once the text has been stable ~1 s, call again with
    `resolve: true`.
  - Cancel in-flight requests when the text changes, and ignore replies for stale text.
  - On `failed`, show "Can't convert this".
  - Offline or on an error: hide the row. Saving is unaffected.
- Show the base-recipe amount, not the amount scaled by the servings chosen in read mode.
- Add a shared API client function in `packages/shared` (`unitPreview`) plus its types.

### Strings (all 7 locales: en, pl, de, fr, es, it, pt) ☑

- `recipes.edit.originalUnits`: "Original units"
- `recipes.edit.displaysAs`: "Displays as"
- `recipes.edit.converting`: "Converting…"
- `recipes.edit.cantConvert`: "Can't convert this"

## Edge cases (all must hold)

1. Unchanged lines keep their conversion. Reordering moves it with the line.
2. Duplicate identical lines are matched once each.
3. Deleted lines drop their conversion.
4. Only the amount changed ("1 cup" → "2 cups" flour): reconverted from the table, no AI.
5. Line already in the user's system ("240 ml milk", metric user): no chip. An imperial user sees the
   cup form.
6. Nothing to convert ("2 eggs", "salt to taste", "a handful"): no chip, nothing stored.
7. Ranges and fractions: convert if supported, otherwise no chip. Never a wrong value.
8. Cup size follows the recipe's source (US for recipes without a source) and stays the same on edit.
9. Editing a swapped line replaces the swap. It is converted fresh and the undo is dropped.
10. Only edited steps get temperatures reconverted.
11. A background lookup never conflicts with an editor (it waits for the lock and does not bump
    `edit_version`).
12. AI lookup fails: saved unconverted, and the chip says "Can't convert this", not a spinner forever.
13. Fast typing: debounced, stale requests cancelled, out-of-order replies ignored.
14. Offline: no chip, and saving works.
15. Unit setting `original`: no chip, no caption.
16. The chip shows base amounts, not the servings-scaled amounts from read mode.
17. Old app builds saving: the server rebuilds correctly from what they send.
18. Rate limit reached: the chip stays "Converting…" until the save, then the background job finishes it.

## Build order

1. ☑ Server: `variant_rebuild.py` + reconcile change + tests (this fixes the reported bug on its own,
   for mobile and web).
2. ☑ Server: background cup lookup job + tests.
3. ☑ Server: preview endpoint + rate limits + tests.
4. ☑ Shared: `unitPreview` client + types.
5. ☑ Mobile: "Original units" caption.
6. ☑ Mobile: "Displays as" row with preview states.
7. ☑ Locales (7).

## Verification

- `uv run pytest` in `services/api` (new and existing recipe and unit tests).
- `pnpm exec tsc --noEmit -p .` in `apps/mobile`.
- On device:
  - Edit a cup line in a converted recipe. The other lines keep ml, and the edited one shows its
    conversion after save.
  - Type a cup ingredient that is not in the table. The chip shows "Converting…" and then the
    amount.
  - Switch the unit setting to original: no caption, no chip.
