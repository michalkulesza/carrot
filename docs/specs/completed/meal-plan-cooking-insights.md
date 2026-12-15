# Meal plan: real "Your cooking" insights

Status: in progress. All open questions were answered with the recommended option (see
"Decisions" at the end); **(Q#)** markers point to them.

> **Update: tips dropped.** The tip card was removed from the web panel and the feature was cut
> everywhere: no `tip` field in `GET /meal-plan/insights`, no `InsightTip` type, no rare-protein
> suggestion query, no `mealPlan.panel.tip.*` strings. Every mention of tips below (design
> reference, query plan step 3, response `tip`, "Tip rules", `TipCard`, tip strings and tests)
> is historical and no longer applies.
>
> **Update: day strip.** Each strip cell is a button for its calendar day (the last cell is the
> client "today", cell `i` is `today - (length - 1 - i)` days). Clicking it shows that day in the
> meal plan (navigates to its week if it is not among the two visible weeks) and flashes the row.
> Quick meals use the amber `bg-fat` token so they differ from recipes (`bg-action`) and nothing
> (`bg-control`).

## Goal

Replace the placeholder data in the web Meal Plan side panel ("Your cooking",
`apps/web/src/pages/MealPlanPage/SidePanel/Insights/placeholderInsights.ts`) with real numbers
computed by the API from the household's meal plan and the recipes' existing AI taxonomy.
The UI (period control, 3 stat tiles, day strip, two bar lists, tip card) stays as built; only
the data source changes, plus loading / empty / error states.

## Design reference

Claude Design canvas "Carrot Mobile Design" › `project/App - Meal Plan.dc.html` › "Meal plan —
interactive" and "States › Insights (default)". Relevant details:
- One interactive variant labels the sub-title "Limburger · what you planned" — the panel
  describes the **plan**, not confirmed cooking.
- Takeaways appear in the plan as quick meals ("Takeaway", "Eating out"; "Leftovers" also exists).
- The 30d tip suggests library recipes for the rare protein: "Fish only once — **Baked salmon**
  and **Fish tacos** are in your recipes."
- Bars are labelled "✦ AI" (classification comes from AI), tooltip `mealPlan.panel.aiHint`.

## What data exists today (findings)

- **No "cooked" tracking exists.** No table/endpoint records a cook session, `cooked_at`, rating
  or view. Cook mode (`apps/{web,mobile}/src/context/CookingModeContext.tsx`) only stores a
  keep-awake flag and calls no API on finish.
- The existing proxy for "cooked" is **planned on a past date**: `GET /recipes/cook-counts`
  (`routes/recipes/cook_counts.py`) counts distinct past `MealPlanEntry.date` per recipe; it
  powers the "Most cooked" sort. These insights use the same definition **(Q1)**.
- `MealPlanEntry` (`models.py`): `id, user_id, household_id, date, recipe_id|null, text|null,
  created_at`; index `(household_id, date)`. No slot / servings / meal type.
- `recipe_id` FK is `ON DELETE CASCADE`: deleting a recipe deletes its past plan entries, so
  history shrinks retroactively **(Q7)**.
- Recipes already carry AI taxonomy arrays (`api/taxonomy.py`, `Recipe.protein`, `Recipe.carb`,
  `Recipe.diet`, ...):
  - `PROTEINS`: chicken, beef, pork, lamb, turkey, fish, seafood, eggs, tofu-tempeh,
    beans-lentils, none
  - `CARBS`: pasta, noodles, rice, potatoes, bread, grains, wraps, none
  - Labels already exist in all 7 locales under `taxonomy.protein.*` / `taxonomy.carb.*`.
  - The placeholder uses different, fixed keys (`veggie`, `potato`, 6 proteins / 5 bases) **(Q3)**.
- Quick meals (`text`) have no classification.
- Schema changes go through `Base.metadata.create_all` + idempotent `ALTER ... IF NOT EXISTS`
  in `main.py`; no Alembic. **This feature needs no schema change** (unless Q1/Q7 pick the
  heavier options).
- Shared hooks pattern: `packages/shared/src/hooks/useCookCounts.ts` — query key under
  `['mealPlan', ...]` plus `useTodayIso()`; `useMealPlanStream` and the meal plan mutations
  invalidate `['mealPlan']`, so anything keyed there refreshes live for free.

## Definitions

All counts are for the **active household**, over a window ending **today (inclusive)** in the
client's local date (`today` query param, validated ±1 day like cook-counts) **(Q2)**.

| Period | Days in window |
|---|---|
| 7d | 7 |
| 30d | 30 |
| 3m | 91 |
| 6m | 182 |
| 12m | 365 |

- **Dish** = one meal plan entry. Duplicate entries of the same recipe on the same date count once.
- **Takeaway** = a quick-meal entry whose normalized text matches the takeaway keyword list
  (see below) **(Q4)**.
- **Days planned** = days in the window with at least one entry (any kind, takeaways included).
  `days_total` = window length.
- **Different dishes** = distinct `recipe_id`s + distinct normalized quick-meal texts, excluding
  takeaways and leftovers **(Q5)**.
- **Day strip** (7d / 30d only, oldest → today): `r` if the day has any recipe entry, else `q`
  if it has any quick meal, else `n`.
- **Protein / carb bars** count recipe entries in the window (quick meals are not classified).
  A recipe with several protein slugs counts once for each **(Q3)**. `none` is never shown.
  Recipes with empty taxonomy (not yet classified) are skipped.
- **Tip**: deterministic rules, no LLM call (see "Tip rules") **(Q6)**.

### Normalization and takeaway keywords

New module `services/api/src/api/meal_plan_text.py`:
- `normalize_quick_meal(text) = casefold(NFKC(text))`, whitespace collapsed, trailing
  punctuation stripped.
- `TAKEAWAY_PATTERNS`: whole-word matches per supported locale, e.g. en `takeaway`, `takeout`,
  `take-out`, `delivery`, `eating out`, `eat out`, `restaurant`, `order in`; pl `na wynos`,
  `dowóz`, `na mieście`, `restauracja`; de `lieferdienst`, `essen gehen`, `bestellen`,
  `imbiss`; fr `à emporter`, `livraison`, `resto`, `restaurant`; es `para llevar`, `a domicilio`,
  `comer fuera`; it `asporto`, `domicilio`, `cena fuori`; pt `take away`, `entrega`,
  `comer fora`. (Final list reviewed by the implementer with a table-driven test.)
- `LEFTOVER_PATTERNS`: `leftovers`, `resztki`, `reste`, `restes`, `sobras`, `avanzi`, `sobrantes`.

## Backend

### Endpoint: `GET /meal-plan/insights?today=YYYY-MM-DD`

New file `services/api/src/api/routes/meal_plan/insights.py` (one endpoint per file), registered
in `routes/meal_plan/__init__.py` **before** `/{date_str}` routes (next to `next_entry`).

Returns **all five periods in one response** so period switching is instant, needs no extra
request, and is trivially safe under rapid taps. Cost: one query over at most 365 days of entries
for one household (index `(household_id, date)`), aggregated in Python.

Query plan:
1. `SELECT date, recipe_id, text FROM meal_plan_entries WHERE household_id = :h AND date
   BETWEEN :today - 364 AND :today` (no recipe join yet).
2. `SELECT id, title, protein, carb FROM recipes WHERE id IN (distinct recipe ids)`.
3. For tip suggestions only: library recipes for the chosen rare protein, via the existing
   `_recipe_filter(household_id)` (`services/recipe_queries.py`), excluding recipes planned in
   the window, limit 2, ordered by "not planned in longest" then title.

Response (snake_case, matching other endpoints):

```json
{
  "periods": {
    "30d": {
      "days_total": 30,
      "days_planned": 26,
      "different_dishes": 21,
      "takeaways": 4,
      "strip": "rrqrrnrrqrrrrnrqrrrqrrnrrqrrnr",
      "protein": [{ "slug": "chicken", "count": 9 }, { "slug": "beef", "count": 6 }],
      "carb": [{ "slug": "pasta", "count": 10 }],
      "tip": {
        "key": "rareProteinSuggest",
        "values": { "protein": "fish", "count": 1 },
        "recipes": [{ "id": "…", "title": "Baked salmon" }]
      }
    },
    "7d": { "…": "…", "strip": "rrqrrrn" },
    "3m": { "…": "…", "strip": null }
  }
}
```

- `protein` / `carb`: sorted by count desc then canonical taxonomy order; zero counts omitted;
  at most 6 proteins and 5 carbs **(Q3)**.
- `tip` may be `null` when no rule fires (the card is hidden).
- Pure aggregation lives in a helper module `services/api/src/api/services/meal_plan_insights.py`
  (`compute_insights(entries, recipes, today) -> dict`) so it is unit-testable without HTTP.
- Move `_parse_cook_counts_today` out of `routes/recipes/common.py` into a shared module
  (e.g. `api/routes/dates.py` as `parse_client_today`) since it is now used by two resources;
  update `cook_counts.py` / `planned_days.py` imports.
- Read-only GET: repeated calls are naturally idempotent.

### Tip rules (first match wins, evaluated per period)

Keys are fixed; the client renders `mealPlan.panel.tip.<key>` with `values`. Protein / carb
slugs inside `values` are rendered through `taxonomy.*` labels on the client.

1. `noPlans` — `days_planned == 0`. Shown inside the empty state (see Frontend).
2. `rareProteinSuggest` — period ≥ 30d, a protein the household planned at least twice in the
   last 12 months has count ≤ 1 in this period, and the library has unplanned recipes with it.
   "Fish only once — **Baked salmon** and **Fish tacos** are in your recipes." (1–2 recipes).
3. `carbDominance` — top carb count ≥ 2 × the second carb and ≥ 3.
   "Pasta 10× vs potatoes 4×."
4. `takeawayRate` — period ≥ 3m and takeaways ≥ 0.75 per week. "Takeaway about once a week."
5. `topRecipe` — period ≥ 3m and the most-planned recipe count ≥ 3.
   "You planned 74 different dishes. Top: **Lemon pasta** (19×)."
6. `missingProtein` — period 7d, top protein count ≥ 2 and fish = 0.
   "Chicken twice, no fish this week."
7. `planningGap` — `days_planned / days_total < 0.5`. "You planned 9 of 30 days."
8. otherwise `null`.

Recipe names in tips are rendered bold and open the recipe preview on click **(Q6)**.

## Frontend

### Shared (`packages/shared`)

- `types`: `MealPlanInsights`, `InsightPeriodStats`, `InsightTip`, `InsightPeriod`.
- `api/mealPlan.ts`: `getMealPlanInsights(todayIso)`.
- `hooks/useMealPlanInsights.ts`: React Query, key
  `['mealPlan', 'insights', householdId, todayIso]`, `staleTime` 60s, calls
  `useMealPlanStream(enabled)` like `useCookCounts`. Because the key is under `['mealPlan']`,
  adding / moving / removing entries (own or other members via the stream) refreshes it.
- Move `INSIGHT_PERIODS` / `InsightPeriod` / `DEFAULT_INSIGHT_PERIOD` into shared so mobile can
  reuse them later.

### Web (`apps/web/src/pages/MealPlanPage/SidePanel/Insights/`)

- Delete `placeholderInsights.ts`; `index.tsx` reads `useMealPlanInsights(activeHouseholdId)`
  and selects `data.periods[period]`. Period switching stays local state (no request).
- `BarList` items come from the response arrays, labels via `t('taxonomy.protein.<slug>')` /
  `t('taxonomy.carb.<slug>')`. Remove the `proteinNotes` concept (the 30d "Fish once in 30 days"
  note becomes part of the tip) **(Q3)**.
- `TipCard` accepts `key/values/recipes`; recipe names render as bold buttons opening the
  existing recipe preview; uses `Trans` for interpolation.
- States:
  - Loading: skeleton tiles / bars (same sizes; no layout jump).
  - Error: one line "Couldn't load your stats" + Retry (refetch).
  - Empty (`days_planned == 0` in the selected period): tiles show `0/N`, `0`, `0`; bars and
    strip hidden; a short message "Plan a few meals and your stats show up here." **(Q8)**
  - A bar section is hidden when its list is empty (e.g. only quick meals planned).
- Header sub-title stays period-based (`insightsSub.<period>`).

### Mobile

Not in this spec: the web design shows Insights only at ≥ lg, and phones use the native app,
whose Meal Plan screen has no insights design. The shared hook/types make a later mobile panel
cheap **(Q9)**.

### Strings (all 7 locales: en, pl, de, fr, es, it, pt)

Add: `mealPlan.panel.tip.{noPlans, rareProteinSuggest, carbDominance, takeawayRate, topRecipe,
missingProtein, planningGap}`, `mealPlan.panel.empty`, `mealPlan.panel.loadError`,
`mealPlan.panel.retry`. Remove the now-unused `mealPlan.panel.tip.{7d,30d,3m,6m,12m}`,
`mealPlan.panel.protein.*`, `mealPlan.panel.base.*`, `mealPlan.panel.fishOnceNote` (only if Q3
picks taxonomy slugs). Plural forms via i18next `_one/_other` where counts appear.

## Tests

- API unit (`tests/test_meal_plan_insights.py`): window boundaries per period (today inclusive,
  future entries excluded); same recipe twice on one day counts once; days planned / strip;
  takeaway and leftover detection table (all 7 locales); multi-protein recipe counting; `none`
  and unclassified recipes skipped; each tip rule fires and the precedence order; tip recipe
  suggestions exclude recipes planned in the window and are household-scoped.
- API route: auth required; household isolation; `today` validation (format, ±1 day); route is
  not shadowed by `/{date_str}`.
- Web: panel renders from a mocked response; period switch makes no request; empty / error
  states; tip recipe click opens preview.

## Acceptance

- `pytest` for services/api passes; `pnpm` typecheck, lint and tests for `apps/web` and
  `packages/shared` pass; web build passes (`SENTRY_AUTH_TOKEN=` blank).
- All new strings in all 7 locales; light and dark mode correct.
- Adding/removing a past or today's entry updates the panel without reload.

## Consistency with "Buy again" (`docs/specs/completed/shopping-buy-again.md`)

That spec adds an append-only `shopping_item_events` log. This spec deliberately adds **no**
table: everything derives from `meal_plan_entries`, which is already a dated, household-scoped
history. If Q1 chooses real cook tracking, the new table should follow the same conventions as
`shopping_item_events`: `household_id` + `user_id` FKs with cascade, a `kind` column, `created_at
timestamptz`, a unique idempotency key so duplicate taps / retries are no-ops (`ON CONFLICT DO
NOTHING`), index `(household_id, created_at)`, and creation via `create_all`. Both features use
the same text normalization idea (casefold + NFKC); keep the helpers in separate modules since
the inputs differ (shopping names strip quantities, quick meals do not).

## Out of scope

- AI classification of quick-meal text (e.g. "chicken wraps" → chicken).
- LLM-written tips.
- Per-member stats, meal slots, servings, nutrition totals.

## Decisions (user accepted every recommended answer, 2026-12-11)

Q1 (a), Q2 (a), Q3 (a), Q4 (a), Q5 (a), Q6 (a), Q7 (a), Q8 (a), Q9 (a). The question texts are kept below for context.

1. **What counts as "cooked"?** (a) A meal plan entry on a past date or today, same as the
   existing "Most cooked" sort — no new tracking. (b) Add explicit cook tracking (a
   `recipe_cook_events` table written when cook mode finishes or via a "Mark as cooked"
   action) and base stats on it. **Recommended: (a).** The design labels the panel "what you
   planned", the data exists for every household today, and (b) would start empty and needs
   new UI on web and mobile. (b) can come later.
2. **Window end.** (a) Last N days ending today, inclusive; future planned days ignored.
   (b) Calendar periods (this month, this quarter). **Recommended: (a)**, matches the
   "last 30 days" labels.
3. **Protein / base categories.** (a) Use the existing taxonomy slugs directly (chicken, beef,
   pork, lamb, turkey, fish, seafood, eggs, tofu & tempeh, beans & lentils / pasta, noodles,
   rice, potatoes, bread, grains, wraps), show the top 6 / top 5 by count, labels from
   `taxonomy.*`. (b) Map onto the design's fixed buckets (seafood→fish, turkey→chicken?,
   tofu/beans/vegetarian→"Veggie", potatoes→potato, grains/wraps dropped) and always show all
   6/5 rows, zeros included. **Recommended: (a).** No lossy mapping, labels and filters match the
   Recipes page, and the bars show what the household really eats. A recipe with two proteins
   counts for both.
4. **How to detect takeaways.** (a) Server-side multilingual keyword match on quick-meal text
   ("Takeaway", "Eating out", "na wynos", ...). (b) Add a "Takeaway / eating out" option when
   adding a quick meal (a new entry flag; web + mobile UI and a column). (c) AI-classify quick
   meal texts. **Recommended: (a)** for v1. It works on existing data with no UI change; (b) can
   come later if matches miss too often.
5. **"Different dishes".** (a) Distinct recipes + distinct quick-meal texts, excluding takeaways
   and leftovers. (b) Distinct recipes only. **Recommended: (a).**
6. **Tip generation.** (a) Deterministic rules (listed above), localized client-side, recipe
   names clickable to open the preview. (b) LLM-written tip per period (cached). **Recommended:
   (a)**: free, instant, translatable and testable.
7. **Deleted recipes erase history** (`ON DELETE CASCADE` on `meal_plan_entries.recipe_id`).
   (a) Accept it for now; stats reflect current recipes. (b) Change to `SET NULL` and keep a
   title snapshot on the entry, so past plan days survive deletion (also changes what the
   calendar shows for past days). **Recommended: (a)**; (b) is a separate data-model change
   worth its own spec.
8. **Empty state.** When the selected period has no entries: (a) show zero tiles plus a short
   "Plan a few meals and your stats show up here" message, hide bars, strip and tip. (b) Hide the
   whole panel. **Recommended: (a).**
9. **Mobile.** (a) Web only now; the shared hook and types are ready for a later mobile panel.
   (b) Also design and build an insights section in the mobile Meal Plan screen now.
   **Recommended: (a)**: no mobile design exists.
