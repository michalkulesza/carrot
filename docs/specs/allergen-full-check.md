# Allergen check: run once against every allergen, filter per person

Status: in progress — rollout steps 1–2 implemented; backfill run and legacy-field removal (steps 3–4) pending

## Why

Today Gemini is asked only about the allergens currently selected for a recipe's audience: the author, every household the recipe is in, and every member of those households (`_allergens_for_recipe` in `services/api/src/api/services/allergen_rechecks.py`). At import it is even narrower: `import_worker._get_allergens` uses only the importer's personal allergens and the target household's, ignoring other members. Because the result depends on who is looking:

- Every allergy change re-runs Gemini on every affected recipe (`enqueue_user_allergen_checks` / `enqueue_household_allergen_checks`). That costs about one call per recipe component per change, and the user sees "checking recipes…".
- Joining or leaving a household, or sharing a recipe, changes the set and needs a recheck.
- `_IngredientFlag.allergen` is a single `str | None`, so an ingredient that contains gluten **and** milk can only report one of them.
- The comment in `packages/shared/src/utils/allergenKeys.ts` ("the backend always checks recipes against this full list, regardless of user preferences") is wrong today. This spec makes it true.

## Goal

1. **One full check per recipe.** Check each ingredient against **all** keys in `ALLERGENS` (`services/api/src/api/constants.py`: EU-14 + 10 intolerances) and store every allergen it contains.
2. **Filter per person, on the device.** Banners, badges, "N avoided" and swap prompts are computed in the app from the stored allergens and the viewer's selection. Changing allergies never calls Gemini for lines that are already checked.
3. **Run only when someone needs it.** A recipe gets checked only if someone who can see it avoids at least one allergen.
4. **Re-check only edited lines.** Changing an ingredient's name, or adding an ingredient, re-checks just those lines. Changing amount or unit, or reordering lines, never triggers a check.
5. **Show when a check is running.** A recipe whose check is in progress shows the "not sure yet" banner. An edited ingredient being re-checked shows a small "checking" indicator on its row.

## The "needs a check" rule

Implement this as a single rule rather than a list of special cases:

> A recipe needs a check when its **audience** avoids at least one allergen **and** at least one of its ingredient lines is **stale**.

- **Audience:** the recipe's author, every member of every household the recipe is in, **plus the audience of every recipe that links to it** (`linked_recipes.parent_recipe_ids`, transitively, with a visited set to stop cycles). The last part keeps a linked child checked when only its parent's audience avoids something; otherwise the parent stays `uncertain` forever (the regression fixed by `completed/allergen-status-without-allergens.md`).
- **A person avoids something** when their `personal_allergens` is non-empty **or any household they belong to** has non-empty `allergens`. This matches how clients filter: the viewer's active set is personal ∪ active household (`RecipeDetailScreen/index.tsx` `unionAllergens`), and a personal recipe that is not shared into the household is still viewed with the household's allergens active.
- **Stale line:** a flag with `allergens == null`, or whose `checked_text` differs from the line's current check key (see *Storage*).

`ensure_allergen_checks(session, recipe_ids)` evaluates the rule and enqueues a check for every recipe that needs one. It is DB-only (no Gemini), so it is safe to call liberally. To keep it cheap on large libraries, the recipe row carries `allergens_complete: bool` (see *Storage*); `ensure` reads that column instead of scanning component JSON.

Call `ensure_allergen_checks` on these events:

| Event | Recipes evaluated |
|---|---|
| Recipe created (`POST /recipes`), bulk/CSV-imported, copied from public | that recipe |
| Recipe imported / re-imported | none: the full check runs inline in the pipeline (see *Import*); `ensure` only as fallback when the inline check failed |
| Recipe shared into a household (`PUT /recipes/{id}/households`) | that recipe |
| Household `allergens` changes (any change) | all recipes in that household + all recipes authored by its members |
| A user's `personal_allergens` changes (any change) | all recipes they authored + all recipes in their households |
| A user joins a household (`/households/join`, invitation accept) | all recipes in that household + the joining user's authored recipes |
| A member leaves / is removed (`_detach_member` copies their recipes) | the copies (their flags are copied, so normally a no-op) |
| A recipe link resolves to a child (`linked_recipes` paths that enqueue parents today) | the child and the parent |
| Ingredient lines edited | that recipe (only stale lines are sent to Gemini, see *Edits*) |

Calling `ensure` on **every** allergy change (not only empty → non-empty) is intentional: it is cheap, it covers adding a new allergen after another member's earlier changes, and it removes transition-detection edge cases. Since a full check covers all allergens, a recipe that is already complete never calls Gemini again.

Results are **never deleted** when allergens are removed. They are already paid for and are reused if allergens come back.

A recipe whose audience avoids nothing is not checked. Its `allergen_status` stays `unknown`, and that is correct because nobody is warned about anything.

## Storage

Per ingredient flag (`ingredient_flags[i]` in `components`, type `AllergenFlag` in `packages/shared/src/types.ts`, `IngredientFlag` in `api/models.py`):

- Add `allergens: string[] | null`. That is every `ALLERGENS` key the line contains. `null` means not checked yet, and `[]` means checked and clean.
- Add `checked_text: string | null`: the **check key** the result belongs to. The check key is the line's parsed name from `ingredient_parser_v2.parse_ingredient` (everything after quantity/unit, including notes such as "(gluten-free)"), casefolded and whitespace-collapsed. When the parser returns no name, the key is the whole normalised line. For a line with a substitution applied, the key is computed from `original_display` (the allergens belong to the original, as `_analysis_ingredients` does today).
- **Legacy `allergen` and `substitute`:** stop writing them to new flags, but keep stored values until rollout step 4. The API fills both **per viewer at response time** in `RecipeOut` serialisation: `allergen` = the first entry of `allergens` that is in the requesting user's active set (personal ∪ active household), else `null`. Storing the first entry would be unsafe: a gluten+milk line would report `gluten` to an old build used by someone avoiding milk, and they would get no warning. `substitute` keeps any stored value so old builds can still swap.
- Keep `substitute_applied`, `original_display`, `original_values`, `linked_allergens`, and `ingredient_name` as they are.

Recipe level:

- `allergens_complete: bool` column (default `false`, added with `ADD COLUMN IF NOT EXISTS` like `allergen_status`): `true` when every line is current. Written by the worker, the import save, and the edit path.
- `allergen_status`:
  - `unknown`: audience avoids nothing and lines are not complete
  - `checking`: a check is queued or running
  - `uncertain`: checked, but an unresolved recipe link remains (today's meaning, from `resolve_linked_allergens`), **or the last check failed** (see *Failures*)
  - `analyzed`: every line is current and no unresolved links

  Add `checking` and handle it everywhere `allergen_status` is read: shared `RecipeOut["allergen_status"]` union in `types.ts`; mobile `ReadView.tsx`, `AllergenSummaryBox.tsx`, `Notice.tsx`, `NutritionBoxGrid.tsx`; web `RecipeNotices.tsx`, `RecipeViewLayout.tsx`, `RecipeEditLayout.tsx`; API `linked_recipes.resolve_linked_allergens` (treat a `checking` linked recipe like an unresolved one) and `showcase.py` fixtures.
- `recipe_allergens(...)` in `linked_recipes.py` reads the new `allergens` lists, so a parent recipe's linked allergens are also the full set.

## Gemini call

- In `services/api/src/api/services/gemini.py`, change `analyze_allergens` to always send the full `ALLERGENS` list (drop the `allergens` parameter). `_IngredientFlag` gets `allergens: list[str]` instead of `allergen` / `substitute`. Constrain the response schema to the `ALLERGENS` keys (enum) and still drop any returned key that isn't in `ALLERGENS`.
- Update `_ALLERGEN_SYSTEM` to report **every** matching allergen per ingredient and remove the substitute instructions, keeping the "reliable evidence only" rules. Update `_discard_unsubstantiated_allergen_flags` to remove only `gluten` / `ncgs` from a line's list (not the whole flag), so milk on an uncertain-gluten sauce survives.
- The same function serves partial checks: it is called with just the stale lines. Same prompt, fewer ingredients.
- **Accuracy check before rollout:** run the new prompt over the fixtures in `tools/extraction-review` and compare against current single-allergen results. A 24-allergen prompt must not lose precision (watch for false gluten on sauces, which the current system prompt guards against). Record the results in this spec.

### Accuracy results (2026-11-30, `tools/extraction-review/compare_allergen_prompts.py`, 917 lines, `gemini-3.1-flash-lite`)

- **First prompt (default temperature):** 5 lost, 95 gained. Output was non-deterministic. Re-running the same lines gave different answers: `½ cup soy sauce` lost both gluten and soybeans, `1 bun/roll` missed gluten every time, and `200 g spaghetti` missed gluten in 1 of 4 runs. With 24 allergens the evidence-only rules over-suppressed gluten on wheat staples.
- **Fix:** `temperature=0` plus a staple-foods paragraph in `_ALLERGEN_SYSTEM` (bread, buns, rolls, pasta and noodle shapes, couscous, tortillas, crackers and cereals count as gluten sources; soy sauce is soybeans + wheat unless it's tamari or gluten-free). Output was stable across repeated runs. The sauce and stock guards still hold (chili garlic sauce, oyster sauce and chicken stock got no gluten), and gluten-free spaghetti stays clean.
- **Final:** 3 lost, 108 gained, no false gluten. Gains are second allergens the old single-allergen format could not report: lactose with milk, gluten with soy sauce, eggs in egg noodles, peanuts and sesame in mixed nuts/seeds. They also include correct new gluten on corn flakes (malt) and vermicelli. Lost: sesame on chilli oil (speculative), lactose on ghee (near lactose-free), soybeans on gochujang (minor miss, acceptable).

## Import

`gemini.enrich_v2_recipe` runs the allergen pass inline today (`gemini.py` ~808) with the importer's allergens. Change it to:

- Before the pipeline, `import_worker` computes `audience_avoids_anything` for the target (importer + target household members, using the *person avoids something* rule) instead of `_get_allergens`.
- If true, `enrich_v2_recipe` runs the full check inline (all components in parallel, as today) and the saved flags carry `allergens` + `checked_text`, so there is no "checking" flash after import. If false, it skips the pass and lines stay `null`.
- `settle_allergen_status` (import save and re-import save) uses the new rule and sets `allergens_complete`. If the inline check raised, save the recipe anyway with lines `null` and call `ensure_allergen_checks` so the worker retries.
- **Auto-substitute** (`recipe_components.serialize_components`, `recipe_reextraction.apply_extraction`, `scripts/reimport_recipes.py`): no longer uses import-time substitutes. After the inline check, for each line whose `allergens` intersect the **importer's** active set, call the substitute service (see *Substitutes*, cache shared) and apply it with the existing `substitute_applied` / `original_display` / `original_values` handling. A substitute lookup failure leaves the line unswapped; it never fails the import.
- The web import preview (`apps/web/src/components/AddRecipeModal/helpers.ts`, `AddRecipeModal/AllergenPopover.tsx`) reads `allergens` from the extraction and, for auto-substitute, applies the substitutes the server already resolved (send them on the extraction result's ingredients as `substitute` only when auto-substitute applied them), instead of picking `ing.substitute` for any flagged line.

## Edits (ingredient lines)

Currently `update_recipe` (`routes/recipes.py`) marks the whole recipe `unknown` and re-queues a full check whenever any ingredient string changes, and `_merge_ingredient_flags` matches flags to lines **by index**, so inserting a line shifts and blanks every flag below it.

New behaviour in `_merge_ingredient_flags`:

- **Match by check key, not index.** For each incoming line compute its check key and look for a stored flag (within the same component, then any component) whose `checked_text` equals it; consume each stored flag at most once. Reordering lines or inserting a line therefore keeps every other line's result.
  - **Key matches** (amount/unit edited, or line moved): keep the stored flag (with `allergens` and `checked_text`); no check.
  - **No match** (name changed, or new line): new flag with `allergens = null`.
  - **Line deleted:** its flag is simply not consumed.
  - **Substitution applied/restored:** keep today's handling (`original_display`); the key comes from the original, so its allergens are already known.
- After merging, set `allergens_complete` from the flags. If any line is stale, call `ensure_allergen_checks` for the recipe; it enqueues only if the audience avoids something, and sets `allergen_status = checking` when it enqueues. Otherwise status is recomputed via `resolved_components_and_status` (no blanket `unknown`).
- **Queue:** reuse `recipe_allergen_checks` (it already coalesces and uses revisions). **No `line_scope` column.** `_process` computes the stale lines itself from the current flags (`allergens is null` or `checked_text != current key`) and sends only those to Gemini. A full check is just the case where every line is stale. This is self-healing when lines move between enqueue and processing, and needs no scope-merging logic.
- **Line guard:** on commit, write results only to lines whose current key still equals the key that was sent, so a concurrent edit never loses work. A newer request that arrived mid-check does not discard the results (they are paid for); if any line is still stale afterwards the job goes back to `pending`.
- **Repeat-safe:** rapid consecutive saves coalesce into one pending row (as today). A save that lands mid-check keeps the results for unchanged lines and re-queues only what is still stale.

## Failures

- A job that fails is retried with backoff (add `attempts` and `next_attempt_at` to `recipe_allergen_checks`; `_claim` skips rows whose `next_attempt_at` is in the future), up to 3 attempts.
- After the last failure, set `allergen_status = uncertain` (never leave it `checking`) and publish `recipe_changed`. The next edit or `ensure` call resets the attempt counter.
- `recover_running_jobs` keeps working as today.

## Substitutes (on demand)

- A new endpoint `POST /recipes/{id}/substitutes` takes `{component, line, avoid: string[]}` and returns a substitute suggestion for that line that avoids every allergen in `avoid ∩ line.allergens`. It validates `avoid` against `ALLERGENS` and checks the user can see the recipe.
- Implement it as a service function (`services/allergen_substitutes.py`) so import auto-substitute uses the same code and cache.
- The suggestion adjusts amounts, reusing the old prompt's rules (`"⅓ cup (95g) smooth peanut butter" → "¼ cup (60g) tahini"`). Because the amount is part of the answer, cache by `(normalised full line, sorted avoid set)` in a small table (`allergen_substitute_cache`), so the same request is answered once for everyone.
- The mobile swap sheet (`RecipeDetailScreen/IngredientSwapSheet.tsx`, `SwapChip.tsx`, `swapHelpers.ts`, `useIngredientAllergenLabels.ts`) and the web equivalent (`RecipeDetailModal/AllergenPopover.tsx`) request the substitute via React Query `useMutation` when the sheet opens, with a loading state and an error state. They are guarded against repeated taps by an in-flight request per line.
- Applying a substitute keeps today's flow (`substitute_applied`, `original_display`, `original_values`, shared `packages/shared/src/utils/ingredientSubstitution.ts`).

## UI

### Recipe banner (mobile + web)
- `allergen_status === 'checking'` shows the existing "not sure yet" banner (`recipes.allergenSummaryIncompleteTitle` / `allergenSummaryIncomplete`). Add wording for the checking case, e.g. "Checking for allergens…", and keep the existing wording for `uncertain`. When both apply, show the checking wording.
- When the check finishes, the live `recipe changed` push (already sent by `_publish_recipe_changed`) refreshes the recipe and the banner settles to its final state with the existing animation patterns.

### Ingredient row indicator (mobile + web)
- An ingredient whose `allergens === null` while the recipe is `checking` shows a small inline "checking" indicator on its row: a compact `ActivityIndicator` (mobile) or spinner (web), with accessibility label "Checking for allergens". It appears in both read and edit views (mobile `RecipeFieldEditors.tsx` included).
- When the line check completes, the indicator fades out (`exitFade`). If allergens were found, the badge fades in. It respects Reduce Motion via `useMotion()`.
- Reuse the existing allergen badge slot on the row (`AllergenBadge.tsx` / `IngredientRow.tsx`) and add a `checking` variant rather than a separate element.

### Filtering
- `collectMatchedAllergens`, `useIngredientAllergenLabels`, `getAllergenName`, `isAllergenActive`, `effectiveAllergenFlag`, the badges and "N avoided" all read `allergens` (plural) and intersect it with the viewer's active allergens: personal + active household, as today. Build this as one shared helper in `packages/shared/src/utils/allergenKeys.ts` (e.g. `matchedAllergens(flag, active)`), used by mobile and web.
- The helper treats `allergens == null && allergen != null` as `[allergen]` so nothing disappears during rollout.
- An ingredient with several matching allergens shows them all, joined with short labels (`allergenShortLabel`).

### Allergies settings screen
- Remove the recheck polling (`useAllergenSelection.ts`, `RECHECK_POLL_MS`, the recheck status line in `AllergenSummary.tsx`) for ordinary changes; web `SettingsPage/AllergiesSection.tsx` likewise.
- When the save response reports that checks were enqueued (`PATCH` returns `checks_queued: number`), show a one-off non-blocking line, e.g. "Checking your recipes for allergens — this runs in the background", driven by the existing `/recipes/allergen-recheck-status` endpoint. Keep that endpoint; it now only reports real Gemini work (first-run and backfill).

## Analytics (Mixpanel)

Add to the typed catalog in `packages/shared/src/analytics/catalog.ts` and fire through the existing consent-gated facade. Allergy choices are health data (GDPR art. 9): **never send allergen keys, names, or counts of avoided allergens**, and never ingredient text.

| Event | Where | Props |
|---|---|---|
| `allergen_swap_opened` | swap sheet / popover opened | — |
| `allergen_substitute_applied` | user applies a swap; server-side for auto-substitute (worker, consent-checked like `recipe_imported`) | `auto: boolean` |
| `allergen_substitute_restored` | user restores the original | — |
| `allergen_substitute_failed` | substitute request errored or returned nothing | `reason: 'error' \| 'none'` |
| `allergen_checking_seen` | the checking banner or row indicator is first shown for a recipe in a session (once per recipe per session) | `scope: 'recipe' \| 'line'` |

Operational metrics (Gemini calls, lines per check, duration, failures, substitute cache hit rate) go to structured logs and Sentry, not Mixpanel.

## Backfill (existing recipes)

- Resumable, batched script in `services/api/scripts/` (follow `backfill_recipe_embeddings.py`): for every recipe whose audience avoids something and is not `allergens_complete`, enqueue a check. Recipes with no audience allergens are skipped.
- Run with `--batch-size`, repeat until `queued=0`, same as the embeddings rollout. Document it in the README next to the semantic search rollout.
- Until a recipe is backfilled it keeps its old `allergen` value, which the shared helper reads as a fallback.

## Cleanup

- Delete `enqueue_user_allergen_checks` / `enqueue_household_allergen_checks` and `import_worker._get_allergens`. Replace them with `ensure_allergen_checks`.
- `_allergens_for_recipe` becomes `recipe_audience_avoids_anything(session, recipe) -> bool` (with the household and parent rules above).
- `public_recipes` copy: stop unconditionally enqueueing; call `ensure` (copied flags normally make it a no-op).
- Fix the comments in `packages/shared/src/utils/allergenKeys.ts` and `services/api/src/api/constants.py` (which points at a non-existent `packages/shared/src/constants/allergens.ts`).
- `docs/TODO.md`: remove "Make the allergen pass opt-in". This spec replaces it.

## Translations

New strings (checking banner, row indicator accessibility label, first-run notice, substitute loading and error) go in all 7 locales: en, pl, de, fr, es, it, pt.

## Tests

API (pytest):
- The rule: a recipe is checked iff its audience avoids something. Covers import, create, share, allergy change (household and personal), join, a personal recipe of a user whose household avoids something, and a linked child whose own audience avoids nothing but whose parent's does.
- A recipe already complete triggers no Gemini on any allergy change.
- Edits: amount/unit change → no check, flags unchanged. Line inserted at the top → no other line rechecked. Lines reordered → no check. Name change → only that line sent to Gemini. New line → only that line. Delete → no check.
- Worker: computes stale lines itself; a concurrent edit to a different line keeps both results; a request that arrived mid-check keeps the results instead of discarding them.
- Failures: retry with backoff; after the last attempt status is `uncertain`, never stuck `checking`.
- `analyze_allergens` returns multiple allergens per line, drops unknown keys, and the gluten guard removes only gluten/ncgs.
- Legacy `allergen` in `RecipeOut` is computed per viewer (gluten+milk line, viewer avoiding milk → `milk`).
- Substitute cache hit and miss; auto-substitute at import applies only lines matching the importer's set and survives a substitute failure.

Clients: typecheck mobile and web. Manually verify the banner, the row indicator, the swap sheet loading/error states and the multi-allergen badges in light and dark.

## Rollout order

1. DB columns (`ingredient_flags` fields are JSON, so no migration; `recipes.allergens_complete`; `recipe_allergen_checks.attempts` / `next_attempt_at`; substitute cache table) + API: full check, rule, edits, failures, substitutes endpoint, per-viewer legacy `allergen`, stored `substitute` kept.
2. Clients read `allergens` with a fallback to `allergen`, handle `checking`, use the substitute endpoint, fire analytics events.
3. Backfill.
4. Once all clients read `allergens`: stop sending the legacy `allergen` / `substitute` fields, delete stored `substitute` values, remove the old recheck paths.
