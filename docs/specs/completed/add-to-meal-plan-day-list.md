# Add to meal plan — C3.1 "Dishes listed per day" (mobile)

Status: complete

## Goal
Replace the month-grid calendar in `apps/mobile/src/components/AddToMealPlanSheet.tsx` (opened from the calendar button on Recipe Details) with the C3.1 design: a scrolling list of days for last week, this week and next week. The list opens with today selected and scrolled into the middle. Each day lists its planned dishes with small photos, and empty days show a dashed "Free" slot. The user taps a day, then taps the orange CTA. A green confirmation with Undo appears and the sheet stays open.

Source design: claude.ai artifact "Migrated Design" → `project/Mobile - Recipe Details.dc.html`, artboard `mc-d4` ("C3.1 · Dishes listed per day"). Its values are listed below, so you don't need the artifact.

## User decisions
- **No × close button** in the header, per `apps/mobile/AGENTS.md`: sheets close by a backdrop tap or a pull-down.
- **"Pick a later date…" becomes "Show next week"**: a text button under the list that appends one more week (like the Meal Plan screen's load-week button). No native date picker.
- **Bottom navigation** stays native (out of scope here).

## Layout (inside `AppSheet`)
1. **Header** (row, gap 12, marginBottom 16): recipe `Thumbnail` 44px with `radiusKey="thumb"` (12). Text column: title `t('mealPlan.addToMealPlan')` in `typography.sheetTitle` with `palette.ink`, and the recipe title in `typography.meta` with `palette.textSecondary`, 1 line, ellipsized. No close button.
2. **Scrollable day list** (`BottomSheetScrollView`/virtualised if warranted; ~21–28 rows is fine as a ScrollView + map only if you justify it, otherwise use `BottomSheetFlatList`/`BottomSheetSectionList` with week sections). Gap between rows 8.
   - **Week header** (sections): left label `typography.kicker`-like (13/700, uppercase, letterSpacing ≈ 0.06em). Labels: "Last week" / "This week" / "Next week" (reuse the `mealPlan.prevWeek|thisWeek|nextWeek` keys that `useMealPlanWeeks` already uses; further weeks use the range as label). Colour is `palette.actionText` for the current week and `palette.textSecondary` otherwise. Right side shows the range (`formatWeekRange`) in 13/400 `palette.textSecondary`. Padding: top 14 (0 for the first section), horizontal 4, bottom 2.
   - **Day row** (Pressable, `accessibilityRole="radio"`, `accessibilityState={{ checked, disabled }}`, label = full date + "today" + planned count):
     - Row: padding 12, gap 12, `alignItems: 'flex-start'`, border 1.5 `palette.control`, radius **18** (add a token, e.g. `radius.option = 18` in `src/theme/radius.ts`; don't hardcode it), background `palette.background`.
     - **Selected:** background `palette.tint`, border `palette.action`. Animate the colour change (~150ms, e.g. Reanimated `withTiming` / `interpolateColor`, or a layout-safe approach).
     - **Past days:** opacity 0.5, disabled (not selectable).
     - **Date column** (width 44, centred): weekday 11/700 uppercase, letterSpacing 0.04em (`typography.microBadge` or a sibling token), coloured `palette.textTertiary`. For today it shows the translated "Today" uppercase in `palette.action`. Below it, the day number in 20/700 (`typography.sheetTitle` metrics): `palette.ink`, or `palette.action` for today.
     - **Content column** (flex 1, gap 8): title `typography.tileTitle` (15/600). The title is "Today" / "Tomorrow" / "Yesterday", else a localized long weekday + day + short month (e.g. "Monday, 30 Nov").
     - **Dish lines** under the title, one per entry (row, gap 10, centred):
       - A 28px thumb with radius `chipThumb` (8). A recipe shows its `Thumbnail`. A quick meal (text entry) shows the tinted `QuickMealThumb`.
       - The title in 14 `palette.bodyOnCard`, 1 line, ellipsized. Weight is 500, or 700 for the current recipe.
       - When this recipe was added in this sheet session, a trailing "ADDED" badge (11/700, `palette.success`). The current recipe sorts first.
     - **Free slot** (no entries): a 28px box with radius 8 and a 1.5 dashed border (`palette.ring`; `palette.action` when selected), followed by "Free" in 14/500 (`palette.textTertiary`; `palette.actionText` when selected).
   - **Footer of the list:** `Button variant="text"` labelled "Show next week", height 44, which calls `loadNextWeek`.
3. **Pinned footer** (outside the scroll; use `footerComponent` / `BottomSheetFooter` or a non-scrolling bottom area so the CTA is always visible):
   - **Confirmation** (visible after an add): reuse and extend `src/components/ui/Notice.tsx` with variants rather than building a new component. Add a `tone` prop: `'allergen'` (default, current look) | `'success'` (bg `palette.successBg`, text/icon `palette.success`, icon `checkmark.circle.fill`). Add an optional `action?: { label: string; onPress: () => void }` that renders a trailing underlined text button (14/600). The text "Added to today" / "Added to Monday 30 Nov" is 14/600. Radius `radius.control`, padding 12/14, marginTop 12. Enter with a fade/slide (`useMotion().entering`) and exit with a fade.
   - **CTA**: `Button variant="primary" size="xl" fullWidth`, marginTop 12. Label `Add to today` / `Add to tomorrow` / `Add to Mon 30 Nov`.
     - If this recipe is **already planned on the selected day** (server data or just added): `variant="secondary"`, `disabled`, and the label becomes "Added to today" / … .

## Behaviour
- **Open:** reset state, select today, scroll so today's row is vertically centred in the list (do it after layout; no visible jump — scroll without animation on open). Keep the existing lazy-mount wrapper (content mounts on first `present()`) and the `AddToMealPlanSheetHandle` API (`present`, `dismiss`).
- **Data:** reuse `useMealPlanWeeks` (move it plus its helpers out of `MealPlanScreen` into a shared mobile location, see Reuse). It gives last/this/next week via `useMealPlanDays`, honouring `preferences.week_start_day`, and the locale from i18n. Show a lightweight loading state (e.g. rows render with Free placeholders hidden, or a small `ActivityIndicator`) while `isLoading`, without layout jumps.
- **Select day:** light haptic (`lightHaptic`) and clear the confirmation. Past days do nothing.
- **Add:** `addEntries.mutate({ date, items: [{ recipeId: recipe.id, recipe }] })`. Pass `recipe` so the optimistic entry shows in the row instantly. The new dish line animates in (entering + layout transition from `useMotion()`).
  - **On success:** success haptic, then show the confirmation for that date and remember the created entry id (find it in the response by `recipe.id`).
  - **On error:** error haptic, plus surface the error (reuse an existing toast/inline pattern if one exists in this flow; otherwise show the Notice in an error tone, which you can add as a third `tone` if cheap).
  - **The sheet stays open** (this differs from the old auto-dismiss).
- **Undo:** `removeEntry.mutate(entryId)` and hide the confirmation. The dish line animates out (exiting). The ADDED badge disappears.
- **Repeated taps:** guard add while `addEntries.isPending` and undo while `removeEntry.isPending`. The CTA is disabled when already planned. Selecting days during a pending add is fine. Undo for an optimistic id must wait for the real id (only show Undo once success has given the real id).
- **Reduced motion:** use `useMotion()` / `useReducedMotion` so every animation turns off.
- **Dark mode:** palette tokens only, no hex.

## Reuse / file organisation
- Move `useMealPlanWeeks` + the helpers it needs (`getWeekStartIso`, `shiftWeek`, `formatWeekRange`, `buildWeekDays`, `WeekDay`, `DAYS_IN_WEEK`, `getEntryTitle`, and the other date formatters used by both) from `src/screens/MealPlanScreen/` to a shared spot (e.g. `src/features/mealPlan/{useMealPlanWeeks.ts,weeks.ts}`, or `src/hooks` + `src/utils`). Update the Meal Plan screen imports. Mechanical move, with no behaviour change.
- Move `DishThumb` / `QuickMealThumb` to `src/components/` (or `components/ui`) with a size variant (`'row'` = current 48 / `'chip'` = 28) instead of a second copy.
- Turn the sheet into a folder: `src/components/AddToMealPlanSheet/index.tsx` (lazy wrapper + content), `DayOptionRow.tsx`, `WeekSectionHeader.tsx`, `DayDishLine.tsx`, `FreeSlot.tsx` (if not trivial), `useAddToMealPlan.ts` (selection, add, undo, confirmation state), `helpers.ts` (day title, CTA label, sorting), `styles.ts` (one shared StyleSheet).
- `ReadView` passes `recipe` (full `RecipeOut`) instead of `recipeId`.
- Delete the old month-grid code. Remove i18n keys that become unused (e.g. `mealPlan.prevMonth` / `nextMonth`) only if nothing else in mobile **or web** uses them. Same for shared `dateUtils` exports.

## Translations
Add every new key to all 7 locales (en, pl, de, fr, es, it, pt), and reuse existing keys first (today/tomorrow/yesterday, undo, free, etc. may already exist; grep for them). Likely new keys: `mealPlan.free`, `mealPlan.addToDay` ("Add to {{day}}"), `mealPlan.addedToDay` ("Added to {{day}}"), `mealPlan.addedBadge` ("Added"; rendered uppercase via style), `mealPlan.showNextWeek`.

## Implementation notes (decided during testing)
- **Hooks outside the sheet:** data hooks run outside `AppSheet`, because `BottomSheetModal` renders its children above `ApiClientProvider`. The content component stays mounted after the first open, because unmounting it on dismiss lost taps. Its state resets on dismiss, and its queries and live stream run only while the sheet is active (`useMealPlanDays(…, enabled)`).
- **Open/close state machine** (`useRevealWhenReady`, closed → opening → open → closing): a tap while closing reverses the close, and taps while opening or open are ignored.
- **Content panning off** (`enableContentPanningGesture={false}`) for this sheet. Otherwise gorhom snaps the list back to 0 while the sheet opens, and today can't be centred reliably. The sheet closes by dragging the grabber bar or tapping the backdrop.
- **Centring** (`useCenterOnToday`): scrolls to today on every layout or content-size change, and puts any drifted scroll back, until the user drags.
- **Hidden-first open** (`useRevealWhenReady`): the sheet is presented at index -1, so the list mounts and centres off-screen. It then snaps to 0, retrying each frame until `onAnimate` confirms it started, because gorhom ignores snaps before its layout is measured. There's a 400ms fallback.
- **Border colours** go through `useResolvedTone`. Selection animates the row's own border and background with `interpolateColor`.
- **Date formatters** are cached (`getDateFormatter` in `features/mealPlan/weeks.ts`).
- **Shared add mutation:** in `useMealPlanMutations`, `addEntries.onSuccess` swaps the optimistic entries for the server's, so Undo can remove the new entry straight away.

## Done when
- The mobile typecheck passes.
- The old calendar is gone, and Meal Plan screen behaviour is unchanged.
- The C3.1 layout matches the values above in light and dark mode.
- Add, Undo, the ADDED badge, the "already planned" CTA and "Show next week" all work.
- Animations run, and they turn off under Reduce Motion.
