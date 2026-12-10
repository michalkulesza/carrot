# Web redesign: app shell and Recipes page

Status: in progress (sections 1–16, 20 built and checked; 17–19, O1, O2 built, being browser-tested) · Branch: `web-redesign` · Status legend: ☐ todo · ◐ in progress · ☑ done

## Context

Implements the redesigned desktop web app from the claude.ai design project
(artifact `QoRQGAvyX7tzj94kmzCZ1a`). **App Screens → Recipes** is the source of truth. The
**App – Recipes** canvas adds detail on the options picked there (M1 Stone sidebar, Q1 search,
H1 household dropdown, C1 account menu, J1 sidebar activity, R4 list + preview, F2 Sort & filter
card, G1 grid, M1 row menu, M2 multi-select, A1 Add recipe, E1–E3 empty states, L1 first load,
D1/D2 dark mode). Phone-sized screens get **W1 · Photo + glass** from the **App – Home** canvas.

Terms used here are defined in [GLOSSARY.md](../../GLOSSARY.md): **Recipe library**,
**Recipe preview**, **Recipe details**, **Cook count**, **Household**.

Supersedes [recipes-table-redesign.md](completed/recipes-table-redesign.md). Also covers the
TODO item "Visual recipe library / grid view".

## Decisions

| Topic | Decision |
| --- | --- |
| Scope | App shell + **Recipe library** page, including the **Recipe preview**. **Recipe details** is out of scope (its web artboard has no picked design yet). |
| Source of truth | App Screens. App – Recipes only for detail on picked options. Anything not decided below follows App Screens exactly; anything that can't is flagged as an open question in its section. |
| Shell | Sidebar, household dropdown, account menu, activity cards and Tonight card are in scope and change every signed-in page. |
| Phone-sized screens (< `md`) | No redesign. Show W1 "get the app" screen; "Continue in browser" shows today's phone layout unchanged. |
| Dark mode | In scope, for every signed-in page plus sign-in/sign-up. Marketing and shared recipe links (`/r/:token`) stay light. Theme saved per browser, default Auto. |
| Font | Whole web app switches from Nunito to the system font stack. |
| Tonight card | "TONIGHT" kicker, photo, title, Start cooking. No cook name, no clock time, no cooking time. |
| Sidebar counts | Recipes = recipes in the **Recipe library**; Shopping = unticked items. Meal plan has no count. |
| Home, Help & feedback | Home is shown with normal styling, no destination yet. Help & feedback opens a menu with Send feedback (Sentry feedback form) and Privacy policy; the floating Sentry feedback button shows only on phone widths. |
| Sort | Recently added (default), Name A–Z, Cooking time, Calories, Most cooked. Column headers (Recipe, Time, Kcal) sort too, sharing the same state as the Sort & filter card; clicking the active header flips the order. Drag reordering is removed. |
| Most cooked | Sorts by **Cook count** (derived from past meal-plan days, see B1). All recipes stay visible; ties fall back to Recently added. The count is not displayed yet. |
| Filters | Sort & filter card has all seven groups (Meal, Time, Diet, Protein, Carb, Cuisine, Method). Dish type stays as the chip row. |
| Carrot AI results | No explanation line; same meta line as regular matches, under a "Carrot AI" heading. |
| Filters match nothing | "No recipes match all N filters", "Remove '<last added filter>'", "Ask Carrot AI" (runs a Carrot AI search with the active filters as words). No explanation text. |
| Row / bulk actions | Duplicate… and Move to household are new; there is no "Add to household" (removed from the refreshed design). Move to household is a submenu of the other households. Add to list opens the L1 popover for a single recipe; the bulk bar adds all ingredients of all selected recipes directly. Bulk bar: Select all, Plan, Add to list, Move to household ›, Delete. |
| Add recipe | Link, Write it yourself, Paste text, plus Photo (kept). No "Found" preview step; no "Save to" picker — always the current household. |
| Imports, timers | Sidebar Imports card replaces the import cards on the Recipes page. A timer click returns to where the timer was started. |
| Preview actions | Plan = existing meal-plan picker; Add to list = all ingredients at default servings with toast + Undo; Cook = cook mode; Open full recipe = current **Recipe details**. |
| List / grid | Remembered per browser, default list. |
| Shipping | One branch `web-redesign`, commit per section, merged to master when the shell and Recipes page are complete. |
| Observability | Web matches mobile: API errors go to Sentry through the shared client (expected network drops as breadcrumbs only), Sentry is off in development, and the redesign's new actions send Mixpanel events from the shared catalogue so web and mobile can be compared. See O1 and O2. |

## Section template

Every section uses the same headings: **Design** (from App Screens), **Today** (current code and
files that change), **Backend**, **Text** (new strings, added to all 7 locales: en, pl, de, fr,
es, it, pt), **States** (loading / empty / error), **Repeat clicks** (what prevents duplicate
work), **Done when** (checklist). Every clickable element in a section has a hover, focus-visible
and pointer state (rule in `apps/web/CLAUDE.md` → Styling); a section is not done without it.
Error reporting and analytics events for every section are listed
in O1 and O2; a section is not done until its rows there are done.

---

## Backend tasks

Backend sections land first; the UI sections that need them say so.

### B1 · Cook count ☑

**Design:** the "Most cooked" sort option (F2). Nothing displays the number yet.

**Today:** nothing records cooking. `meal_plan_entries` (date, recipe, household) is never pruned,
so the full history exists.

**Backend:**
- **Cook count** = number of distinct dates before the client's local today on which the recipe
  appears in the current household's meal plan.
- New endpoint `GET /api/recipes/cook-counts?today=YYYY-MM-DD` → `{ [recipeId]: count }` for the
  active household, only recipes with count > 0. One grouped query
  (`COUNT(DISTINCT date) … WHERE household_id = :h AND date < :today GROUP BY recipe_id`).
- Validate `today` (ISO date, within ±1 day of server UTC date to tolerate time zones).
- No new table, no backfill: adding a past entry counts immediately, removing one takes it away.

**Text:** none.

**States:** web treats a failed request as "all zero" (sort falls back to Recently added) and
logs it.

**Repeat clicks:** read-only.

**Done when:**
- ☑ Endpoint + pytest: distinct days, today excluded, other household's plan ignored, deleted
  entries not counted.
- ☑ Shared client + `useCookCounts` hook in `packages/shared`, query key includes `today` and
  household; invalidated on meal-plan changes.

### B2 · Duplicate recipe ☑

**Design:** "Duplicate" in the row menu (M1).

**Backend:** `POST /api/recipes/{id}/duplicate` creates an independent copy in the active
household titled "<name> (copy)" with photo, components, ingredients, steps, taxonomy, tags and
notes. Not linked to the original. Queues embedding and allergen check like a new recipe. Accepts
an `Idempotency-Key` header so a retried request returns the same copy.

Built as: optional body `{ title }` (the client sends the localized "<name> (copy)"; the server
falls back to English); keys stored per user in `recipe_duplications`. An R2 photo is copied to
a new key (deleting either recipe deletes its own image); an external photo URL is reused. A
failed R2 copy returns 502 and nothing is saved. Source evidence, related recipes, favourite and
position are not copied.

**Text:** copy suffix `recipes.copySuffix` "(copy)"; toast `recipes.duplicated` "Recipe duplicated".

**Done when:**
- ☑ Endpoint + pytest (fields copied, image reused or copied in R2, idempotent retry).
- ☑ Shared client + mutation (`useRecipes().duplicate.mutate({ id, title, idempotencyKey })`;
  create the key once per user action with `createRandomId` from `utils/randomId` and reuse it on retry).

### B3 · Move to / Add to household ☑

**Design:** "Move to household…" and "Add to household…" in the row menu and bulk bar.

**Today:** `PUT /api/recipes/{id}/households` sets the full list of households;
`DELETE /api/recipes/{id}/households/{household_id}` removes one (meal-plan entries are left
as they are).

**Backend:**
- Bulk-capable endpoints: `POST /api/recipes/households/add` `{ recipe_ids, household_id }` and
  `POST /api/recipes/households/move` `{ recipe_ids, from_household_id, to_household_id }`.
  Membership checked for both households. Both are idempotent (adding to a household that already
  has the recipe is a no-op; moving to one that has it just removes it from the source).
- Move keeps meal-plan entries in the old household (current behaviour).
- `GET /api/recipes/planned-days?ids=…&from=YYYY-MM-DD` → per-recipe count of planned days today
  or later in the current household, for the move confirmation.
- Broadcasts `recipe_changed` to both household scopes.

Built as: both endpoints return 204, take 1–500 ids (deduplicated) and are all-or-nothing: 403 if
not a member of a named household, 404 if any recipe isn't linked to one of the user's households
(or authored by them), 400 for a move to the same household. Events go per recipe to the target,
the source and every other household the recipes are in. `planned-days` takes comma-separated
`ids` (max 500) and `from` (client's today, ±1 day of the server date like `cook-counts`); recipes
with 0 days are omitted.

**Text:** see M1/M2.

**Done when:**
- ☑ Endpoints + pytest (membership, idempotency, both scopes notified).
- ☑ Shared client + mutations (`useRecipes().addToHousehold.mutate({ recipeIds, householdId })`,
  `useRecipes().moveToHousehold.mutate({ recipeIds, fromHouseholdId, toHouseholdId })`;
  `useRecipePlannedDays(recipeIds, householdId)` from `hooks/useRecipePlannedDays` returns
  `plannedDays` keyed by recipe id).

### B4 · Remove manual recipe order ☑

**Today:** drag reordering in `components/RecipesTable` calls `PATCH /api/recipes/order`; only
the web uses it.

**Backend:** remove the endpoint, `reorderRecipes` from `packages/shared/src/api/client.ts` and
the hook in `packages/shared/src/hooks/useRecipes.ts`. The stored order column is dropped in a
**later release**, once nothing reads it (tracked in TODO.md).

Nothing reads `position` anymore: `GET /api/recipes` and `/mine` sort newest first
(`created_at desc, id desc`), and household detach copies no longer carry it.

**Done when:**
- ☑ Endpoint, client, hook and web drag code removed; tests updated.
- ☑ TODO.md entry for dropping the column.

### B5 · Bulk delete ☑

**Design:** "Delete" in the bulk bar.

**Backend:** `POST /api/recipes/delete` `{ recipe_ids }` with the same rules as the single
delete; already-deleted ids are ignored so retries succeed.

Built as: returns 204, takes 1–500 ids (deduplicated). Ids that don't exist are ignored. If any
existing recipe isn't authored by the user the whole request fails with 403 and nothing is
deleted. `recipe_changed` is published per recipe to each household it was in, and thumbnails are
removed from storage like the single delete.

**Done when:**
- ☑ Endpoint + pytest.
- ☑ Shared client + mutation (`useRecipes().removeMany.mutate(recipeIds)`).

---

## UI sections

### 1 · Design tokens and typography ☑

**Design:** warm neutral palette from `project/design.md` (ink `#1C1C1E`, cards `#F7F5F2`,
controls `#EFEBE6`, action orange `#CF6528`, orange text `#A9521D`, tint `#FCEBDD`, dividers
`#E6DFD6` / `#E8E2DB`, error, success, allergen, note colours), Stone sidebar colours and the
espresso active colour from App Screens, radii 20 / 14 / 10 px, 4-px spacing scale, system font
stack, tabular numerals for numbers.

**Today:** `apps/web/src/index.css` `@theme` holds the current palette, macro colours and
`--font-nunito`.

**Plan:** define every colour as a semantic token (`--color-surface`, `--color-surface-card`,
`--color-control`, `--color-ink`, `--color-ink-secondary`, `--color-action`, …) with a light and
a dark value (dark values from D1/D2), switched by a `data-theme` attribute on `<html>`. Replace
Nunito everywhere with the system stack and remove the Nunito font loading. Components use only
semantic tokens, no hex values.

**Action fill:** light-mode `--color-action` darkened from `#CF6528` (white text 3.79:1) to
`#BB5B24` (same hue, white text 4.53:1, passes WCAG AA); hover `#A75120` (5.47:1). Orange text,
tints and the dark-mode action values (`#CF6528` / hover `#E3773C`) are unchanged.

**Text:** none.

**Done when:**
- ☑ Tokens for light and dark defined; old tokens that are no longer used removed.
- ☑ Nunito removed (CSS, font files/links, `font-nunito` classes).
- ☑ Every page still renders legibly in light mode before later sections restyle it (checked:
  Recipes, Meal plan, Shopping, Settings, sign-in, sign-up).

### 2 · Sidebar ☑

**Design (M1 · Stone):** logo; household card (avatar, name, member avatars) opening H1; nav
Home, Recipes (count), Meal plan, Shopping (count), Settings with the espresso active item;
activity cards (section 5); Tonight card (section 6); Help & feedback; user row with name and
settings cog opening C1. When a **Recipe preview** opens, the sidebar folds to an icon rail and
the Tonight card shrinks to its photo.

**Today:** `components/Sidebar/index.tsx` (+ `SidebarLink`, `HouseholdButtonSkeleton`),
`components/AppShell.tsx`, `components/HouseholdSwitcher.tsx`, `components/NextMealCard.tsx`.

**Backend:** none (Recipes count from the library query, Shopping count from the shopping list
query).

**Text:** `nav.home`, `nav.helpFeedback` (reuse existing nav keys where they exist).

**States:** household card and counts show skeletons while loading; counts are hidden on error.

**Repeat clicks:** nav links are idempotent; the fold animation ignores clicks while running.

**Done when:**
- ☑ Layout, colours and active state match App Screens.
- ☑ Home shown with normal styling and no destination; Help & feedback opens the feedback menu (see Decisions).
- ☑ Recipes and Shopping counts; no Meal plan count.
- ☑ Folds to icons when a preview opens, unfolds when it closes (`SidebarFoldContext` / `useSidebarFold().setFolded`, called by section 15).
- ☑ Keyboard: every item reachable and labelled.

### 3 · Household dropdown (H1) ☑

**Design:** popover from the household card listing households (avatar, name, "3 members · 125
recipes"), the current one ticked; then Invite people, Household settings, Create household.

**Today:** `components/HouseholdSwitcher.tsx`, `pages/SettingsPage/HouseholdsSection.tsx`,
`CreateHouseholdModal.tsx`.

**Backend:** check `GET /households` returns member and recipe counts; add them if not.

**Text:** `households.membersAndRecipes` "{{members}} members · {{recipes}} recipes",
`households.justYou` "Just you · {{recipes}} recipes".

**States:** loading rows; error row with retry.

**Repeat clicks:** switching ignores clicks while a switch is in flight.

**Done when:**
- ☑ Switch, invite, settings and create all work from the dropdown.
- ☑ Closes on Escape and outside click; focus returns to the card.

Done so far: `components/Sidebar/HouseholdDropdown/**` (rows, loading, error with retry, keyboard nav), `GET /households` returns `member_count` and `recipe_count`, `household_switched` tracked (source `sidebar`); switching ignores clicks in flight. Not yet checked visually in light/dark.
Hover/focus states added.

### 4 · Account menu (C1) ☑

**Design:** popover from the cog: user name and role ("Admin · Limburger"), Profile, Settings,
Theme (Light / Dark / Auto segmented), Units (Metric / US segmented), Sign out.

**Today:** settings in `pages/SettingsPage/AccountSection.tsx`; `unit_system` preference exists
(`usePreferences`). The theme picker (now `components/Sidebar/AccountMenu/ThemePicker.tsx`; was `components/ThemePicker.tsx`, built on the shared
`components/SegmentedControl.tsx`) was built early with section 19 and sits temporarily in
Settings → Preferences ("Look" row in `PreferencesSection.tsx`). **Move it into this menu** and
remove the Settings row.

**Backend:** none (units use the existing preference).

**Text:** theme reuses the existing shared keys `settings.look`, `settings.appearanceLight`,
`settings.appearanceDark`, `settings.appearanceAuto` (same as mobile); new: `account.units`, `account.unitsMetric`, `account.unitsUS`, `account.profile` (reuse existing keys
where present).

**States:** units change is optimistic, rolled back with a toast on error.

**Repeat clicks:** segmented controls ignore re-selecting the active value; sign-out reuses the
existing confirmation.

**Done when:**
- ☑ Theme saved per browser (default Auto, follows `prefers-color-scheme`) and applied before
  first paint (no flash). Done with section 19; `theme_changed` is already tracked.
- ☑ Theme picker moved from Settings into this menu.
- ☑ Units switch updates the preference; `units_changed` fired once per change (O2).
- ☑ Profile and Settings navigate; Sign out works.

**Done so far:** `components/Sidebar/AccountMenu/**` (popover opens upwards from the cog, or from
the avatar when the sidebar is folded). Profile goes to `/settings#profile` (no separate profile
page). Role line = member role in the active household (via `useMembers`) + household name.
Units: Metric = `metric`, US = `imperial`; legacy `original` shows neither selected. Sign out
reuses `LogoutConfirmModal`. Arrow keys also reach the segmented controls; Escape/Tab close and
return focus. New keys (account.units, unitsMetric, unitsUS, profile, roleAdmin, roleMember,
unitsFailed) are merged into the 7 locales.
Hover/focus states added; popover anchors bottom-left to the trigger and clamps to the viewport.

### 5 · Sidebar activity cards (J1) ☑

**Design:** two small white cards above Tonight: **Timers** ("2 running", each with name, ticking
time and a draining ring) and **Imports** ("1 of 3", rows reading / waiting / saved).

**Today:** timers in `context/TimerContext.tsx` (`TimerEntry` has recipe, component and step);
imports shown by `pages/RecipesPage/ImportJobCards.tsx` / `ImportJobCard.tsx` via `useImportJobs`.

**Backend:** none.

**Plan:**
- `TimerEntry` gains `origin: 'view' | 'cook'`. Clicking a timer opens **Recipe details**
  scrolled to that step (`view`) or cook mode on that step (`cook`).
- When a timer's recipe is deleted (recipe stream event or 404), the timer is removed.
- The Imports card replaces the import cards on the Recipes page; retry, review duplicate and
  dismiss keep working from the card.

**Text:** `activity.timers`, `activity.running` "{{count}} running", `activity.imports`,
`activity.importsProgress` "{{done}} of {{total}}", import status labels (reuse existing).

**States:** cards hidden when there are no timers / imports.

**Repeat clicks:** retry uses the existing import retry guard.

**Done when:**
- ☑ Timers tick and rings drain; click returns to the right place for both origins.
- ☑ Timer removed when its recipe is deleted (recipe list + 404 lookup).
- ☑ Imports card shows reading / waiting / failed rows (saved jobs leave the list); Recipes page import cards removed. Not visible at phone widths (no sidebar); tracked in TODO.md.

**Done so far:** `components/Sidebar/ActivityCards/**` (Timers and Imports cards, folded icon form with count),
`TimerEntry.origin`, `openRecipe(..., { cook })` and `CookMode` `initialStep` for cook-origin clicks,
`sidebar_timer_opened` in the catalogue and wired. New text keys are merged into the 7 locale files.
Hover/focus states added.

### 6 · Tonight card ☑

**Design:** espresso card: "TONIGHT" kicker, photo, recipe title, orange "Start cooking". Shrinks
to its photo when the sidebar folds. Photo and title open Recipe details; Start cooking opens cook mode.

**Today:** `components/NextMealCard.tsx`, `NextMealCardSkeleton.tsx`, `NextMealCardLabel.tsx`.

**Backend:** none (existing next-meal query).

**Text:** `tonight.kicker` "Tonight", reuse `startCooking`.

**States:** skeleton while loading; card hidden when nothing is planned tonight (keep today's
behaviour for "tomorrow"/later if the current card shows it — confirm against App Screens).

**Repeat clicks:** Start cooking navigates once.

**Done when:**
- ☑ No cook name, no clock time, no cooking time.
- ☑ Start cooking opens cook mode for that recipe.
- ☑ Checked visually in light and dark.

**Done so far:** `NextMealCard` rebuilt as the espresso card (new `--color-tonight*` tokens), photo
fallback icon tile, skeleton incl. compact, hidden on error/nothing planned. Later meals still
shown, kicker becomes Tomorrow / date. Start cooking: openRecipe then openCookMode (`#cook`),
1 s repeat guard. New keys `tonight.kicker`, `tonight.startCooking` merged into the 7 locales.
Hover/focus states added. Photo + title are one button opening Recipe details (`openRecipe(id)`, 1 s
guard; folded photo too); no analytics event (catalog has no recipe-opened event).

### 7 · Page header ☑

Done so far (sections 7, 9, 10, 16; checked in a browser): `RecipesHeader`, `DishTypeChips`, `ActiveFilterStrip`, `SortFilterCard` and `useRecipeBrowseState` in `pages/RecipesPage`; sort helpers in `packages/shared/src/taxonomy/sort.ts` with node tests. Phone layout keeps `PageHeader` and `FilterBar`.

**Design:** "Recipes" title with count, search bar (section 8), orange "Add recipe", "Sort &
filter" button with an active-count badge, list / grid toggle.

**Today:** `components/PageHeader.tsx`, `pages/RecipesPage/index.tsx`, `AddRecipeFab` in
`AppShell.tsx`.

**Text:** `recipes.sortFilter` "Sort & filter", `recipes.viewList`, `recipes.viewGrid`
(reuse `recipes.addRecipe`).

**Repeat clicks:** Add recipe opens one modal; toggle is idempotent.

**Done when:**
- ☑ Badge shows the number of active filters + non-default sort.
- ☑ List / grid choice remembered per browser, default list.

### 8 · Search (Q1) ☑

**Design:** search field "Search or describe a dish… 'quick, no dairy'"; typing opens a panel:
**Matches** (title highlights, meta "35 min · Dinner · Anna") then **Carrot AI** ("ideas that
fit", "Looking through your 125 recipes…" while loading, darker skeleton). No keyboard hints.

**Today:** `pages/RecipesPage/RecipeSearch/` replaces `RecipeSearchInput.tsx`, `SearchOverlay.tsx`
and `SearchResultItem.tsx`: `index.tsx` (field + combobox keyboard handling), `SearchPanel.tsx`,
`SearchResultItem.tsx`, `CarrotAiLoading.tsx`, `SparkleIcon.tsx`, `helpers.ts` (result building,
title highlighting, meta line), `useRecipeSearch.ts` (wraps `useSemanticRecipeSearch`, 350 ms
debounce, ≥ 3 chars, plus `browse_searched` tracking). Colours and shadows are `search-*` tokens
in `index.css` with light and dark values.

**Built:**
- Field: sparkle icon when empty, search icon while typing, round clear button. Sits in the
  current page header (slot widened to 480 px) until section 7 moves it under the title row.
- Matches: title matches, then ingredient matches (the matched ingredient is appended to the meta
  line), with a count. Query words are highlighted in titles.
- Carrot AI: shown from 3 characters; results already in Matches are removed. While loading:
  three dots, "Looking through your N recipes…" and three skeleton rows; results from a previous
  query are hidden while a new one loads. Same meta line as Matches, no explanation.
- Meta line: cooking time · first meal type · added by (added by only in a household).
- Keyboard: input is an ARIA combobox; ↑/↓ move through both sections, Enter opens, Escape
  closes the panel (a second Escape clears). No visible key hints.
- Panel closes when the field loses focus; clicking a result keeps focus until it opens.
- AI search failure leaves a Sentry breadcrumb `carrot_ai_search_failed` (O1); the server reports
  the error itself. `useSemanticRecipeSearch` now also returns `isSemanticError`.

**Backend:** none.

**Text:** `search.placeholder`, `search.label`, `search.clear`, `search.matches`,
`search.carrotAi`, `search.ideasThatFit`, `search.lookingThrough` (plural forms). Removed the
now unused `recipes.sectionRecipes`.

**States:** loading skeleton for Carrot AI only; "No results" when nothing matches and AI is done
or failed. E3 (no match + AI failed, offline variant, Try again) comes with section 18.

**Repeat clicks:** debounced; stale responses ignored (React Query key per debounced query, the
superseded request is aborted, results from an older query are not shown while loading).

**Done when:**
- ☑ Matches first, then Carrot AI, de-duplicated; AI results use the same meta line, no
  explanation.
- ☑ ⌘K and other key hints removed (there were none on web).
- ☑ Light and dark checked in the browser.
- ☑ `search_result_opened` (`kind`, `position`, 1-based within its section) in the shared
  catalogue and fired once when a result is opened (O2).

### 9 · Dish type chips ☑

**Design:** chip row: All, Favourites (★), then dish types (Pasta, Curries, Salads, Eggs, Pizza,
Fish, Breakfast, Bakes…). Active chip uses stone/espresso.

**Today:** `pages/RecipesPage/FilterBar/**` (`FavouritesChip`, `CategoryFilterDropdown`);
taxonomy in `packages/shared/src/taxonomy`.

**Text:** reuse `taxonomy.*` labels and `recipes.filterFavourites`.

**Done when:**
- ☑ Chips map to taxonomy dish types and favourites; state in the URL like today.

### 10 · Active filter chips and count ☑

**Design:** removable chips for active filters ("Meal: Dinner ✕") above the list, and
"38 of 125" count.

**Today:** `FilterBar/index.tsx`, `recipes.shownOfTotal`.

**Text:** `recipes.filterChip` "{{group}}: {{value}}", reuse `recipes.shownOfTotal`,
`recipes.clearAll`.

**Done when:**
- ☑ Chips update live when filters change; ✕ removes one; Clear all when any is active.

### 11 · Recipes table (list view) ☑

**Design:** columns RECIPE (thumbnail, title, tags under the title), TIME, SERVES, KCAL,
MACROS (P / F / C), BY (avatar); hover shows "Plan"; ··· opens M1. Compacts when a preview is
open.

**Today:** `components/RecipesTable/**` (sortable rows, `GripIcon`, `SortIndicator`,
`ColHeader`, `MacroCell`, `RowMenu`, `useSortableRecipes`).

**Plan:** remove drag reordering (B4). Column headers sort through the same `?sort=&dir=` state as
the Sort & filter card. Row menu uses the shared web context menu from **App – Menu** (stone
glass, icons left, 34–36 px rows, cascading submenus). KCAL and MACROS are bars as drawn in App
Screens; favourite star sits after the title; hover Plan fades in and out.

**Text:** reuse existing column keys; `recipes.plan` "Plan".

**States:** L1 skeleton (section 18).

**Done when:**
- ☑ Matches App Screens in full and compact mode.
- ☑ Click a row opens the preview; hover Plan opens the meal-plan picker.
- ☑ Grip, sort indicators and `useSortableRecipes` removed.

**Done so far:** table rebuilt against App Screens (68 px rows, 48 px thumbnails, tag chips, clock
TIME, macro bars over "22P 24F 28C", BY avatar), hover Plan chip fades in/out, favourite star after
the title, Recipe / Time / Kcal headers sort through the shared `?sort=&dir=` state
(`browse_sort_changed` source `table_header`). Row menu (··· and right-click) uses the shared
`components/ContextMenu` (App – Menu). Checked in a browser, including the compact layout (section 15);
KCAL stays a number as in App Screens.

**Shared context menu:** `components/ContextMenu` is the one web menu (App – Menu): row types action,
subtitle, custom icon, section title, inline choice, checked, destructive, disabled, submenu; only
one open at a time; outside click closes. Moved onto it: table and grid row menus, Sidebar account
menu and household switcher, Imports row ···, language switcher, Settings My recipes row, shopping
aisle chip, Recipe details linked-recipe menu. Menus the App – Menu inventory lists that don't exist
in code yet (Recipe details ···, household chip, ingredient ···, aisle Move to group, meal plan,
import Open original / Finish myself) come with their features.

### 12 · Row menu (M1) ☑

**Design:** Add to meal plan, Add to shopping list, Select, Edit, Duplicate, Move to household,
Share link, Delete ("Add to household" was dropped from the refreshed design).

**Today:** `components/RecipesTable/RowMenu.tsx`, `pages/RecipesPage/CardMenu.tsx`,
`DeleteRecipeModal.tsx`, `AssignToMealPlanModal.tsx`.

**Backend:** B2, B3.

**Plan:**
- **Move to household…** — pick one other household; confirmation "It won't be in <household>
  anymore." plus "It's planned on N days here." only when N (today or later, B3) > 0.
- **Select** starts multi-select (M2) with this row selected.

**Text:** `recipes.duplicate`, `recipes.moveToHousehold`,
`recipes.moveConfirmTitle`, `recipes.moveConfirmBody`, `recipes.movePlannedDays`
"It's planned on {{count}} days here.", `recipes.select`.

**Repeat clicks:** every action disables while its request runs; endpoints are idempotent.

**Done when:**
- ☑ All items work; toasts on success; errors surfaced.

**Done so far:** full M1 menu via `RecipeActions/useRecipeActions.ts` (list, compact, grid; ··· and
right-click). Follows the refreshed design: "Duplicate…" opens the anchored Duplicate recipe dialog
(name pre-selected, household picker; API takes optional `household_id`); "Move to household ›" is a
submenu of other households → move confirmation; no "Add to household" (removed from the design).
"Add to shopping list" opens the L1 popover where the menu item was. Checked in a browser.

### 13 · Multi-select and bulk bar (M2) ☑

**Design:** checkboxes on rows; floating bar "N selected", Select all, Plan, Add to list,
Move to household ›, Delete; ✕ clears.

**Today:** none.

**Backend:** B3, B5.

**Plan:**
- **Plan:** pick one day; all selected recipes are added to it.
- **Add to list:** all ingredients of all selected recipes, default servings.
- **Move to household:** as M1, for all selected. The move confirmation says
  "{{count}} of these recipes are planned here on upcoming days." (count = selected recipes with
  planned days > 0 from `useRecipePlannedDays`), omitted when 0. Key
  `recipes.moveBulkPlannedRecipes`.
- **Delete:** one confirmation stating how many recipes.

**Text:** `recipes.selectedCount` "{{count}} selected", `recipes.selectAll`,
`recipes.bulkDeleteConfirm` "Delete {{count}} recipes?".

**Repeat clicks:** bar buttons disable while a bulk request runs.

**Done when:**
- ☑ Select via M1 or checkbox; Escape clears; all bulk actions work and report failures (bulk endpoints are all-or-nothing, so there are no partial failures; see O1).

**Done so far:** `useRecipeSelection`, checkboxes, floating `BulkBar` (Select all, Plan, Add to list,
Move ›, Delete, ✕), Escape clears; selection survives list/grid switch. Bulk Add to list adds all
ingredients directly (the L1 popover is one recipe at a time). Checked in a browser.

### 14 · Grid view (G1) ☑

**Design:** photo cards with time, title, author, tags and kcal; favourite on the image.

**Today:** `pages/RecipesPage/RecipeCard.tsx` (phone layout).

**Done when:**
- ☑ Grid matches App Screens; same click, menu and selection behaviour as the list.

**Done so far:** `pages/RecipesPage/RecipeGrid/**` photo cards (time pill, favourite on image,
title + avatar, tags, kcal), shared menu, selection checkbox; phone `RecipeCard` unchanged. Checked in
a browser.

### 15 · Recipe preview (R4) ☑

**Design:** clicking a recipe slides in the **Recipe preview** on the right; the list compacts
and the sidebar folds. Shows title, "Added by Anna · from instagram.com", Plan / Add to list /
Cook, stats (time, serves, kcal, protein), Ingredients, "Open full recipe →". Clicking another
row switches the preview.

**Today:** clicking opens `components/RecipeDetailModal`; `useOpenRecipeFromQuery.ts`.

**Plan:**
- Plan = existing meal-plan picker; Add to list = all ingredients at default servings, toast
  with Undo; Cook = cook mode; Open full recipe = current **Recipe details**.
- Selected recipe kept in the URL so it survives reload and back/forward.

**Text:** `preview.addedBy` "Added by {{name}}", `preview.from` "from {{site}}",
`preview.openFull` "Open full recipe", `preview.addedToList`, `common.undo`.

**States:** skeleton while the recipe loads; error with retry; closes if the recipe is deleted.

**Repeat clicks:** Add to list disables until done; Undo once.

**Done when:**
- ☑ Animations match App Screens; Escape closes.
- ☑ All four actions work.

**Done so far:** `RecipePreview/**` + `useRecipePreviewParam` (`?preview=`); list compacts to 400 px
(design compact rows), sidebar folds while open, no layout jump on close; Plan, Add to list (L1
popover), Cook, Open full recipe. Grid view shows the compact list while previewing. Themed thin
scrollbars app-wide. Checked in a browser.

**L1 · Add to shopping list popover** (`components/AddToListPopover`, from App – Meal Plan): servings
stepper, ingredient checkboxes, "In list" marker, Undo toast. Used by the row menu, the preview and a
cart button on meal-plan dishes. No pantry-staple marker (no such concept yet; tracked in TODO.md).

### 16 · Sort & filter card (F2) ☑

**Design:** floating stone-glass card on the right edge with a soft dim behind; SORT BY list
(Recently added, Name A–Z, Cooking time, Calories, Most cooked; clicking the active one flips
direction); then filter groups with counts; "Clear all"; "Show N recipes". Filters apply
instantly (count, chips and badge update live). Covers the preview while open.

**Today:** `FilterBar/**`, `packages/shared/src/taxonomy/filter.ts`.

**Backend:** B1 for Most cooked.

**Plan:** all seven groups: Meal, Time, Diet, Protein, Carb, Cuisine, Method. Sort and direction
stored in the URL with the filters.

**Text:** `recipes.sortBy` (exists), `sort.recent`, `sort.name`, `sort.time`, `sort.kcal`,
`sort.mostCooked`, `recipes.activeCount` "{{count}} active", `recipes.showCount`
"Show {{count}} recipes".

**Done when:**
- ☑ Sorting works for all five options; Most cooked ties fall back to Recently added.
- ☑ Live filter counts per option.
- ☑ Escape and the dim close the card.

### 17 · Add recipe modal (A1) ◐

**Design:** "Add a recipe — Paste a link and Carrot does the rest." Link field first; OR; Write
it yourself; Paste recipe text.

**Today:** `components/AddRecipeModal/**` (url, image, text modes).

**Plan:** link first, then Write it yourself, Paste text and Photo. Pasting a link starts the
import immediately; progress shows in the sidebar Imports card. No "Found" preview, no "Save to"
picker (current household).

**Text:** `addRecipe.title`, `addRecipe.subtitle`, `addRecipe.writeYourself`,
`addRecipe.blankRecipe`, `addRecipe.pasteText`, `addRecipe.fromNotes` (reuse existing where
present). Also added: `addRecipe.fromPhoto` (Photo tile), `addRecipe.untitledRecipe` (blank
recipe title).

**Repeat clicks:** Import disables after the first click; duplicate detection keeps working.

**Done so far:** link view (header, link field with platform chip, Import recipe, OR, three tiles:
Write it yourself, Paste recipe text, From a photo) and a text/photo sub-view with Back, kept in
sync with `?mode=`. Pasting a recognised link starts the import at once. Write it yourself saves a
blank "Untitled recipe" in the current household and opens it in edit mode. The "From Personal
Library" list is kept below the tiles. New tokens `dialog-*`, `fill-strong*`, `shadow-dialog`,
`shadow-fill-strong` (light and dark).
Hover/focus states added. Paste button in the link field reads the clipboard (link: imports at once; other text: just fills the field; denied/empty: focus + toast `addRecipe.clipboardUnavailable`).

**Done when:**
- ☑ All four ways built; modal closes after starting an import.
- ☐ Checked in light and dark; imports and Write it yourself run end to end (browser testing in progress).
- ☑ `add_recipe_started` wired (`kind`: url, text, photo, blank; once per action, after the repeat-click guard).

### 18 · Page states (L1, E1, E2, E3) ◐

**Design:**
- **L1 first load:** skeleton rows.
- **E1 no recipes:** "Your recipe box is empty", Paste a link / Write a recipe, source icons.
- **E2 filters match nothing:** "No recipes match all N filters", "Remove '<last added filter>'",
  "Ask Carrot AI" (runs a Carrot AI search with the active filters as words). No explanation.
- **E3 search, no match + AI failed:** "No recipe called '<query>' yet."; "Carrot AI couldn't
  answer"; offline variant "Looks like you're offline. Matches still work."; Try again. No
  "Import from a link".

**Today:** `RecipesLoadingSkeleton.tsx`, `NoRecipesEmptyState.tsx`,
`NoMatchingRecipesEmptyState.tsx`.

**Text:** keys for every string above, with `{{count}}`, `{{filter}}`, `{{query}}`.

**Done when:**
- ☐ Each state matches App Screens in light and dark (built; browser check in progress).

**Done so far:** L1 skeleton (list + grid), E1, E2 (events fire in click handlers), E3 built; `browse_suggested_filter_removed` and `browse_ai_asked_from_empty_state` catalogued.

### 19 · Dark mode (D1, D2) ◐

**Design:** D1 (Recipes, dark) and D2 (Search, dark).

**Plan:** dark values for every semantic token (section 1, done — defined under
`[data-theme='dark']` in `index.css`); applies to every signed-in page,
the existing **Recipe details** modal and cook mode, sign-in and sign-up. Marketing and `/r/:token`
forced light. Images, shadows and glass effects tuned for dark.

**Done so far:** `src/theme.ts` + `context/ThemeContext.tsx` (`useTheme()` →
`{ theme, resolvedTheme, setTheme }`) keep `data-theme` and `theme-color` in sync with the saved
preference (`localStorage` key `carrot-theme`, default Auto, follows OS changes live) and force
light on `/marketing` and `/r/*`. A pre-paint inline script applies the same rules before first
paint (try/catch, falls back to light); `vite/themeBootPlugin.ts` generates it and the
`theme-color` meta tag from the constants in `src/theme.ts`, so there is one source. Tailwind `dark:` follows `data-theme`. Hard-coded
colours moved to tokens with dark values: aisle colours, import-source and platform colours, step
highlight, shadows (`shadow-*` tokens, darker in dark mode), `text-action-foreground` on
`bg-action` fills. Left as-is on purpose: scrims and white text over photos, print HTML
(`MealPlanPage/helpers.ts`), `HouseholdGate` gradient, sign-in feature-card gradients. Light /
Dark / Auto picker (`components/Sidebar/AccountMenu/ThemePicker.tsx` on the shared radiogroup
`components/SegmentedControl.tsx`, arrow-key navigation; also used by the **Recipe details** edit
ingredients toggle) lives in the sidebar account menu (section 4).

**Done when:**
- ☑ Theme switching: saved per browser, default Auto, applied before first paint, forced light
  on `/marketing` and `/r/*`, picker with keyboard support.
- ☐ Recipes and search match D1/D2 (sections 7–8 are built; browser check in progress).
- ☐ Other pages checked for contrast (WCAG AA) and no hard-coded light colours. Recipes, Meal plan,
  Shopping, Settings, sign-in and sign-up checked in dark; **Recipe details** modal, cook mode and
  Add recipe modal still to check. In dark mode primary buttons use dark text on orange for AA
  contrast (`--color-action-foreground`); revisit with design (TODO.md).

### 20 · Phone-sized screens: get the app (W1) ☑

**Done so far:** `components/GetAppScreen` mounted in `App.tsx`; hidden on `/r/*` and `/marketing`
(reuses `isForcedLightPath`), only below `md`, dismissal in localStorage read synchronously. Rebuilt
against W1: design photo `auth-photo-2.jpg` → `public/get-app/phone-photo.jpg`, logo, glass card,
App Store button with "Download on the" line, 16 s alternating zoom. Open: real App Store URL
(placeholder constant).

**Design (App – Home → W1 · Photo + glass):** full-screen food photo with a slow zoom, dark glass
card "Carrot lives on your phone", short pitch, App Store button, "Continue in browser".

**Today:** phone widths render `BottomNav` and the card list.

**Plan:**
- Shown below `md` on app pages, signed in or out. Not on `/r/:token` or marketing.
- App Store button only (Google Play added when Android ships).
- "Continue in browser" closes W1 and shows today's phone layout unchanged; the choice is
  remembered per browser.
- Respects `prefers-reduced-motion` (no zoom).

**Text:** `getApp.title`, `getApp.pitch`, `getApp.downloadOn`, `getApp.continueInBrowser`.

**Done when:**
- ☑ Appears only where intended; dismissal persists.

---

## Observability

### What mobile does today

- **Sentry** (`apps/mobile/app/_layout.tsx`): DSN from `EXPO_PUBLIC_SENTRY_DSN`, disabled in
  development, root wrapped with `Sentry.wrap`. `apps/mobile/src/api/client.ts` passes
  `reportError` to the shared `createApiClient`: expected network errors (dropped connection,
  timeout, offline…) become `network` breadcrumbs, everything else is `captureException` tagged
  `apiContext`. `Sentry.setUser` on sign-in/out, `captureFeedback` from the bug-report screen,
  targeted `captureException` for edit-lock and shared-token failures.
- **Mixpanel**: consent-gated adapter (`src/lib/analytics`), events typed in
  `packages/shared/src/analytics/catalog.ts`, browse events fired from `useBrowseAnalytics`
  (filters, dish types, favourites, clear all, most-restrictive removal, view toggle, sort, search,
  empty state).

### What web does today

- `apps/web/src/main.tsx`: Sentry with the DSN hard-coded, **enabled in development**,
  `browserTracingIntegration`, and the feedback widget auto-injected as a floating button.
  `ErrorBoundary` captures render errors; `AuthContext` sets the Sentry user.
- `apps/web/src/api/client.ts` does **not** pass `reportError`, so failed API calls never reach
  Sentry.
- Mixpanel adapter matches mobile (`apps/web/src/lib/analytics.ts`, consent-gated). Web fires only
  part of the browse catalogue (favourites, clear all, sort, search, allergen swap).

### O1 · Sentry ◐

**Plan:**
- Move the "expected network error" filter and the report function into `packages/shared`
  (`createErrorReporter({ captureException, addBreadcrumb, expectedNetworkPattern })`), so mobile
  and web share one implementation. Web's pattern covers browser fetch errors ("Failed to fetch",
  "NetworkError when attempting to fetch resource", "Load failed", `AbortError`).
- Pass `reportError` to `webClient`. Every mutation added by this plan (duplicate, move/add to
  household, bulk delete, units, household switch, add to list) then reports failures with its
  `apiContext`.
- DSN from `VITE_SENTRY_DSN`; `enabled: !import.meta.env.DEV`. Check the Sentry Vite plugin
  uploads source maps for each release in CI.
- Route-named transactions with the React Router tracing integration instead of bare
  `browserTracingIntegration`.
- `Sentry.ErrorBoundary` around the sidebar, the **Recipe preview** and the Sort & filter card
  (tag `region`), each with a small inline fallback, so one failing region doesn't blank the page.
- Targeted reports:

  | Where | Report |
  | --- | --- |
  | Bulk actions (13) | Failed bulk request (endpoints are all-or-nothing) → `captureMessage` (warning), tag `bulkAction`, extra `{ total }` (`lib/reportBulkFailure.ts`) |
  | Cook counts (B1, 16) | Network errors via `reportError`; also report a non-OK response (`captureMessage`, tag `apiContext: cookCounts`, extra `status`) — a 400 means the device clock is more than a day off. The UI falls back to zeros |
  | Carrot AI search (8, 18) | Breadcrumb only — the server already reports `semantic_search` failures |
  | Timer whose recipe was deleted (5) | Breadcrumb `timer_removed_recipe_deleted` |
  | Theme applied before first paint (4) | No Sentry (runs before init); wrapped in try/catch, falls back to light |

- Sidebar **Help & feedback** (section 2) opens a menu with Send feedback (Sentry form) and Privacy
  policy; the floating auto-injected Sentry feedback button shows only on phone widths.

**Done when:**
- ☑ Shared reporter used by mobile and web; mobile behaviour unchanged.
- ☑ Web API errors appear in Sentry with `apiContext`; network drops appear only as breadcrumbs.
- ☑ No events from local development.
- ☑ Region error boundaries in place (`RegionErrorBoundary` around the sidebar, Recipe preview and Sort & filter card).
- ☐ Source maps resolve in a production stack trace. Web reports to its own Sentry project `carrot-web` (mobile stays on
  `carrot`); CI takes the DSN from the `VITE_SENTRY_DSN` Actions variable and the source-map
  upload token from the `SENTRY_AUTH_TOKEN` Actions secret. Open: source maps are still served
  publicly; deleting them after upload is undecided (TODO.md).
- ☑ Targeted reports (bulk actions, cook counts, timer) built; AI search and theme are breadcrumb-only or unreported by design.

### O2 · Analytics events ◐

Event names go in `packages/shared/src/analytics/catalog.ts` so mobile can adopt the same ones.
No recipe titles, search text or ingredient names are sent — only kinds, counts and lengths.
Everything stays behind the existing consent banner.

**Existing events, wired on web:**

| Event | Section |
| --- | --- |
| `browse_dish_type_toggled`, `browse_favourites_toggled` | 9 |
| `browse_filter_applied`, `browse_filter_removed` | 10, 16 |
| `browse_filters_cleared` (new `source` values `filter_card`, `chip_row`) | 10, 16 |
| `browse_sort_changed` (`sort`: `recent`, `name`, `time`, `kcal`, `most_cooked`) | 16 |
| `browse_view_toggled` | 7 |
| `browse_searched` (already on web) | 8 |
| `browse_empty_state_shown` (via `useEmptyStateTracking`) | 18 |

**New events:**

| Event | Props | Section |
| --- | --- | --- |
| `search_result_opened` | `kind: 'match' \| 'carrot_ai'`, `position` | 8 |
| `browse_suggested_filter_removed` | `filter_group`, `filter_value`, `result_count` | 18 (E2) (built, catalogued) |
| `browse_ai_asked_from_empty_state` | `active_filter_count` | 18 (E2) |
| `recipe_preview_opened` | `view` | 15 |
| `recipe_preview_action` | `action: 'plan' \| 'add_to_list' \| 'cook' \| 'open_full'` | 15 |
| `recipe_menu_action` | `action: 'plan' \| 'add_to_list' \| 'select' \| 'edit' \| 'duplicate' \| 'move_household' \| 'share_link' \| 'delete'` | 12 |
| `recipe_bulk_action` | `action: 'plan' \| 'add_to_list' \| 'move_household' \| 'delete'`, `count` | 13 |
| `add_recipe_started` | `kind: 'url' \| 'text' \| 'photo' \| 'blank'` | 17 |
| `household_switched` | `source: 'sidebar'` | 3 (done) |
| `theme_changed` | `theme: 'light' \| 'dark' \| 'auto'` | 4 (wired in `AccountMenu/ThemePicker`) |
| `units_changed` | `units: 'metric' \| 'us'` | 4 (wired in `AccountMenu/UnitsPicker`) |
| `sidebar_timer_opened` | `origin: 'view' \| 'cook'` | 5 (wired) |
| `tonight_cook_started` | — | 6 |
| `get_app_shown`, `get_app_store_clicked`, `get_app_continued_in_browser` | — | 20 |

**Done when:**
- ☑ Types added to the shared catalogue.
- ☐ Each event fires once per user action (not on re-render), checked in Mixpanel's live view (in progress).
- ☐ No event fires without consent (adapter is consent-gated; confirm in the live view).

---

## Order of work

1. Section 1 (tokens, font) → 19 (dark-mode token values) so later sections are built in both themes.
2. O1 (Sentry parity), then backend B1–B5. O2 events are added inside each UI section as it is built.
3. Shell: 2, 3, 4, 5, 6.
4. Recipes page: 7, 8, 9, 10, 11, 14, 15, 16, 12, 13, 17, 18.
5. Section 20 (W1).
6. Verify: `tsc`, eslint, web build, i18n key tests, pytest; visual check against App Screens in
   light and dark; then merge `web-redesign` to master.

## Follow-ups (TODO.md)

- Mobile Home "Most cooked" section: recipes with **Cook count** > 0 only.
- Web Home (later), where the cook count will also be shown.
- Drop the stored manual recipe order column after B4 has shipped.
