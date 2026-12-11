# Web Meal Plan redesign

Design source: claude.ai design project `QoRQGAvyX7tzj94kmzCZ1a`, artboard **App - Meal Plan**
(`project/App - Meal Plan.dc.html`, block "Meal plan — interactive" + "States"). Visual rules from the
project's `design.md` (warm neutrals, orange `#CF6528` actions, 20px card radius, 14px buttons) — map
every colour to the existing semantic tokens in `apps/web/src/index.css` (dark mode must work).
Follow `apps/web/CLAUDE.md` (Tailwind only, hover/focus-visible/cursor/transition on every clickable,
React Query) and the root CLAUDE.md (one-component-per-file, 7 locales, repeated-tap safety).

Context menus: reuse the existing `apps/web/src/components/ContextMenu` (same usage as
`pages/ShoppingListPage/AddItemRow/CategoryChip.tsx`). Never build a one-off menu.

## Layout (desktop, ≥ lg)

Page = header row + two columns (`gap-4`): **Week list** card (flex-1, white surface card, top radius 20)
and **Side panel** card (400px, white surface card, top radius 20). Both scroll independently and fill
the viewport height.

### Header row
- Title "Meal plan" (28/800, -0.03em).
- Spacer, then **week stepper**: `bg-control` track (radius 12, padding 3) with ‹ button (34×36),
  centre white pill (min-w 116, h 36, radius 9, soft shadow) showing **"7 – 13 Dec"** (13.5/700) over
  a sub-label (11, tertiary): "This week" / "Next week" / "Last week" / otherwise empty — the centre
  pill click jumps to this week. › button.
- **Add week to list** button (h 42, radius 13, white with 1px inset ring, bag icon + label).
- **Print** icon button (42×42, same style) → existing `printMealPlan` adapted to the visible range
  (or month of the visible week if the helper can't take a range).
- **···** icon button → ContextMenu: "Export XLSX" (existing export), "Go to this week".

### Week list (left card)
- Shows **two weeks**: the selected week and the following one. Section heads: "THIS WEEK"/"NEXT WEEK"/
  "LAST WEEK" or the plain range for others (12/800, +0.08em, tertiary) + range "7 – 13 Dec" (12.5).
- Week starts on `preferences.week_start_day`. URL state: `?week=YYYY-MM-DD` (first day of the selected
  week), replacing the old `?month=`; keep old `?month=` links working by redirecting to that month's
  first week.
- Data: `useMealPlan` is month-keyed — call it for every month the 14 days touch (max 2) and merge.
  Keep `useMealPlanStream` live updates.
- **Day row** (min-h 52, radius 16, padding 8/12/8/6, 1px divider between rows): 58px date column
  (weekday 11/800 +0.08em tertiary; number 20/800), then a wrapping row of **dish chips**, then a
  34×34 **+** button (radius 11, `bg-control`).
  - Today: row bg warm tint (`#FFFAF5` → token), weekday in orange-text, number in action orange.
  - Selected day (picker open for it): highlighted bg + soft shadow; its + becomes solid orange.
  - Empty day shows "Free" (13.5, tertiary).
  - Clicking the row or its + opens the **picker** in the side panel for that day.
- **Dish chip** (radius 14, `bg-card`, padding 6/10/6/6, max-w 260): 40px thumb (radius 11; recipe
  image via existing `RecipeThumb`; quick meal = striped placeholder with first letter), name 14/700
  single-line ellipsis, meta 12 secondary: "20 min · <first category/tag>" for recipes, "Quick meal"
  for text entries. Hover: `bg-control`.
  - Click (and right-click) → ContextMenu anchored below the chip:
    1. View recipe (book icon) — `openRecipe` (hidden for quick meals)
    2. Start cooking (play icon) — open the recipe in cook mode (reuse existing CookMode entry; hidden for quick meals)
    3. separator
    4. Move to next day (calendar icon) — `moveEntry({id, to: date+1})`
    5. Swap dish (swap icon) — open picker for that day in replace mode (add new, then remove old — existing pattern)
    6. Add to shopping list… (bag icon) — existing `AddToListPopover` anchored to the chip (hidden for quick meals)
    7. separator
    8. Remove from plan (× icon, destructive) — `removeEntry`; toast "Removed <name>" with **Undo** (re-adds the same recipe/text on that date)
  - Dish chips are draggable onto another day (keep existing move-by-drag behaviour).
  - Any day row is a drop target for recipes dragged from the picker (adds to that day).

### Side panel (right card)
Two modes. Default = **Insights**. Picker replaces it while a day is selected; × returns to Insights.

**Insights — "Your cooking" (PLACEHOLDER DATA, no backend yet)**
- Title "Your cooking" (17/700), sub "<household name> · last 30 days" (period-dependent label).
- Segmented control 7d / 30d / 3m / 6m / 12m (default 30d), switching works locally.
- 3 stat tiles (`bg-card`, radius 12): "26/30 days planned", "21 different dishes", "4 takeaways".
- Day strip (only 7d/30d): grid of small bars coloured Recipe (orange) / Quick meal (light orange) /
  Nothing (control), with legend.
- "MAIN PROTEIN ✦ AI" bar list (Chicken, Beef, Veggie, Pork, Fish, Eggs) and "BASE ✦ AI" bar list
  (Pasta, Rice, Potato, Bread, Noodles); bars on `#F1ECE6` track, orange / orange-text fill, count right.
- 💡 tip card on orange tint.
- All numbers come from one file `SidePanel/Insights/placeholderInsights.ts` keyed by period (values
  from the design), so the backend can replace it later. Mark the file with a header comment saying it
  is placeholder data pending the stats API. Category/protein labels go through i18n.

**Picker — "Add to <Thu 10>"**
- Header: "Add to Thu 10" (17/700), sub "Click another day to switch", × close (34×34 control button).
- Search field (h 42, radius 13, `bg-card`, search icon): "Search recipes or type a quick meal". Autofocus.
- Category chips row (h 30, radius 15; active = dark ink bg / light text) — reuse the Recipes page
  taxonomy/category source.
- "Sort & filter" button (with active-count badge) + active filter chips; toggles an inline filter card
  (`bg-card`, radius 14) with grouped chips, "Clear" and "Show N". Reuse the Recipes page filter/sort
  state logic (`pages/RecipesPage` FilterBar/SortFilterCard hooks) rather than reimplementing.
- Result count + sort label line (12, tertiary).
- When the query is non-empty: a **quick meal** row first — orange 42px + tile, "Add “<q>”", "Quick meal ·
  no recipe needed" → adds `{text}`.
- Recipe rows: 42px thumb, name 14/700, meta "25 min · 600 kcal", round 32px add button. After adding,
  that button shows ✓ (orange) for the current day; adding is idempotent per click (disable while pending).
- Rows are draggable onto day rows.
- Empty: "No recipes match. Clear filters".
- Clicking another day row while the picker is open retargets the picker.

### Add week to list
Opens the same add-to-list popover UI with the ingredients of every recipe dish in the selected week
(grouped per recipe, select all/none, "To: <list>", Cancel / Add N) — extend `AddToListPopover` to
accept multiple recipes if it only takes one. Disabled when the week has no recipe dishes.

### Toast
Use the existing toast system; add-to-list success toast reads "Added N items" with "View list" and
"Undo" if the existing popover already supports it — don't build a new toast component.

## Below lg (tablet / narrow web)
Single column: week list full width; side panel hidden. + / day click opens the picker as a
right-side sheet overlay (same component). Insights not shown. Phones keep the existing GetAppScreen.

## Removals
Delete the old desktop month calendar and modals once unused: `DesktopCalendar.tsx`,
`CalendarDayCell.tsx`, `DayActionModal.tsx`, `RecipePickerModal.tsx`/`RecipePickerItem.tsx`, old
mobile `DayRow.tsx`/`useScrollToToday.ts` if replaced, `react-feather` and HeroUI Button/`PageHeader`
usage on this page. Check `AssignToMealPlanModal` and other importers before deleting.

## Out of scope
- Real "Your cooking" stats / AI classification (backend later).
- Sidebar "Meal plan" count badge, timers, meal times ("18:30"), "who cooks".

## Acceptance
- `pnpm` typecheck, lint and tests for `apps/web` pass; web build passes (`SENTRY_AUTH_TOKEN=` blank).
- All new strings in all 7 locales.
- Light and dark mode both correct.
- Rapid repeated clicks on +, add, move, remove, swap don't create duplicates.
