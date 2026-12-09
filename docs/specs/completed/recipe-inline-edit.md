# Recipe page: read and edit on one page (mobile)

Status legend: ☐ todo · ◐ in progress · ☑ done

## Context

`RecipeDetailScreen/index.tsx` renders either `<ReadView>` or `<EditView>`. Each view has its own
`ScrollView`, so tapping Edit (the pencil in the transparent header, which is always visible)
unmounts the read page and mounts a fresh edit page scrolled to the top. Someone reading step 7
who wants to fix a typo has to scroll back down. Leaving edit mode drops them at the top again.

Goal: one page with one persistent `ScrollView`. Each section switches between its read and edit
form in place, and whatever the user was looking at stays where it was on screen, both on entering
and on leaving edit mode.

## Decisions (resolved 2026-12-09, with the user)

| Area | Decision |
|---|---|
| Approach | **One page.** A single persistent `ScrollView`; sections swap read ⇄ edit in place. Not "two views with synced scroll". |
| Platforms | **Mobile only.** The web `RecipeDetailModal` is unchanged. |
| Read-only boxes in edit mode | **Kept and dimmed** (opacity ~0.4, not pressable, hidden from screen readers as interactive): issue banner, allergen summary, reading-prefs card, source notes. Layout barely moves. |
| Position keeping | A **scroll anchor**: before switching, find the topmost visible ingredient/step row (or section if none). After switching, scroll so the same item sits at the same screen Y. Applies to enter, cancel, save, conflict exit and leaving because the app was backgrounded. |
| Transition | A short **opacity dip** of the scroll content (out ~100 ms → swap + re-anchor → in ~150 ms) hides the one-frame layout jump. With Reduce Motion on: no fade, anchoring still applies. |
| New-recipe screen | Keeps using `EditView` (always edit mode, no read form). The sheet wiring it shares with the recipe page moves into a hook so both use the same code. |
| Grocery mode / ingredient swaps | Entering edit **cancels grocery mode** and **clears swap previews** and closes the swap sheet (today they are lost anyway, because `ReadView` unmounts). |

## Design

### Page structure

Replace the `ReadView`/`EditView` branch in `index.tsx` with a new `RecipePage.tsx` that always
renders one `ScrollView` and takes `editing` + the edit-draft state. Section by section:

| # | Read form | Edit form | Key |
|---|---|---|---|
| 1 | `HeroImage` | `EditHero` | `hero` |
| 2 | `TitleBlock` | `EditTitleBlock` | `title` |
| 3 | `TaxonomySection` | `TaxonomySection` + `onChange` | `taxonomy` |
| 4 | `RecipeIssueBanner` | same, dimmed | — |
| 5 | `AllergenSummaryBox` | same, dimmed | — |
| 6 | `NutritionStrip` | `EditStatsGrid` | `stats` |
| 7 | `ServesCookRow` (selected servings + cook) | `ServesCookRow` (base servings, no cook button) | `serves` |
| 8 | `ReadingPrefsCard` | same, dimmed | — |
| 9 | `IngredientsSection` | `EditIngredientsSection` | `ingredients`, `ing:<ci>:<ii>` |
| 10 | `StepsSection` (deferred) | `EditStepsSection` | `steps`, `step:<ci>:<si>` |
| 11 | `SourceNotesSection` | same, dimmed | `source-notes` |
| 12 | `NotesSection` | `NotesSection` (live in both: it saves on its own) | `notes` |
| 13 | `RelatedRecipesSection` | `RelatedRecipesSection editing` | `related` |
| 14 | — | `DeleteRecipeButton` footer | — |

- Sections that are deferred in read mode (`contentReady`) mount immediately once editing starts.
- Sheets: `IngredientEditSheet` / `StepEditSheet` render only while editing.
  `AddToMealPlanSheet`, `GroceryModeBar`, `IngredientSwapSheet` and `ScreenToast` render only while
  reading.
- Keyboard: wrap the page in `KeyboardAvoidingView` with `enabled={editing}`, and switch
  `keyboardDismissMode` (`interactive` reading, `on-drag` editing) and
  `automaticallyAdjustKeyboardInsets` (reading only) as props. Never change the wrapper type: that
  would remount the `ScrollView`.
- Bottom padding: `getGroceryBarClearance` while reading in grocery mode, `40 + insets.bottom`
  while editing (as today).
- `useScrollToStep` lives on the persistent page, so a deep-link step focus no longer fires again
  after leaving edit mode. That re-fire happens today, because `ReadView` remounts.

### Shared edit wiring

Move the sheet targeting and draft callbacks out of `EditView.tsx` into a hook
`useEditSections.ts`. It covers `useItemSheetTarget` ×2, the sheet ingredient/step/category
handlers, title/taxonomy/group-name/servings handlers, `nutritionValues`, `checkingLines` and its
analytics effect. `EditView` (new-recipe screen) and `RecipePage` both use it. `EditView` keeps
its current behaviour and API.

### Scroll anchor: `useScrollAnchor.ts`

- `register(key)` returns a stable ref callback (memoised per key) that stores the row's `View` in
  a `Map`. The read and edit forms of an item register the **same key**. Read ingredient rows use
  `entry.componentIndex` / `entry.ingredientIndex`. Read step rows and edit rows use their
  `ci` / `si`.
- `capture()`: measure the registered views with `measureInWindow`. The viewport top is
  `insets.top + HEADER_HEIGHT` (reuse the constant from `useScrollToStep`, exported). Pick the
  topmost **row** key (`ing:`/`step:`) whose bottom is below the viewport top. If none is visible,
  pick the topmost section key. Record `{ key, screenY }`. If the scroll offset is less than half
  the hero height, record `top` (stay at 0).
- `restore(anchor)`: after the new form has laid out (wait for 2 animation frames, then measure),
  find the same key. If it is missing, fall back to the section key (`ing:1:4` → `ingredients`),
  then to the nearest preceding section in table order. Then
  `scrollTo({ y: clamp(offset + (newScreenY - anchor.screenY), 0, maxOffset), animated: false })`.
- A **generation counter** is bumped on every switch; a restore from an older switch does nothing.
- On unmount, cancel pending frames and timers.

### Switching: `useModeTransition.ts`

`switchMode(apply)`:
1. If a transition is running, ignore the call.
2. `Keyboard.dismiss()`, wait one frame (the keyboard inset change can move the offset), then
   `capture()`.
3. Fade the content wrapper out (Reanimated shared value; skip if Reduce Motion is on).
4. `apply()` (this sets `editing`), then `restore()`, then fade in.
5. Expose `transitioning` so the header disables Edit / Cancel / Save while it runs.

Wire it into `useEditDraft`. It gets an optional `runTransition(apply)` argument. `handleEdit`
runs `setDraft` + `setEditing(true)` inside it **after the lock is acquired**: capture at that
moment, not at tap time, because the user may scroll while the lock request is in flight.
`exitEditing` and `leaveEditingForBackground` run their `setEditing(false)` inside it. The
auto-edit route param (`edit=1`) skips anchoring and starts at the top. `NewRecipeScreen` passes
nothing (no transition).

### Dimmed wrapper: `DimmedWhileEditing.tsx`

`<DimmedWhileEditing active={editing}>`: opacity animates 1 ↔ 0.4 (instant with Reduce Motion),
`pointerEvents={active ? 'none' : 'auto'}`, and the children are hidden from screen readers
while active (`accessibilityElementsHidden` / `importantForAccessibility="no-hide-descendants"`).

### Entering edit resets read-only state

On `editing` becoming true: `groceryMode.handleCancel()`, close the swap sheet and clear swap
rewrites (add a `reset()` to `useIngredientSwap` if none exists), and dismiss the meal-plan sheet.

## Edge cases (all must hold)

1. **Scrolled to the very top** → stays at the top in both directions.
2. **Mid-ingredients / mid-steps** → the same row stays at the same screen Y in both directions.
3. **Anchor row removed while editing** (deleted step) → falls back to the section, no jump to the top.
4. **Rows added while editing** → the read anchor still resolves by `ci`/`si`.
5. **Near the bottom, new form shorter** → offset is clamped, no blank overscroll.
6. **Edit tapped before deferred sections mounted** (right after navigation) → sections mount, anchor resolves (usually `top`).
7. **Edit lock request in flight while the user scrolls** → capture happens when the lock is granted.
8. **Lock refused / recipe locked** → no transition, no fade, read page untouched.
9. **Rapid Edit / Cancel / Save taps** → the transition guard and disabled header buttons stop overlapping switches. Existing `enterPendingRef`/`savingRef` guards stay.
10. **Keyboard open** (notes editor in read mode, or title in edit mode) when switching → dismissed first, anchor captured after.
11. **Save fails / conflict** → stays in edit, position untouched. "Reload" after a conflict exits with anchoring.
12. **App backgrounded past the 30 s grace period** → leaves edit mode with anchoring, kept draft restored on the next Edit (existing behaviour).
13. **Recipe deleted / removed by someone else** → navigates away as today; pending restores are cancelled on unmount.
14. **Grocery mode active or swap sheet open** when Edit is tapped → cancelled/closed, bar hidden, edit opens.
15. **Deep-link step focus** (`stepIndex` param) → fires once only, not again after leaving edit.
16. **Reduce Motion on** → no fades, anchoring still works.
17. **Android** → `KeyboardAvoidingView` `height` behaviour, text header buttons. Same anchoring.
18. **New-recipe screen** → unchanged behaviour (regression check).
19. **Live update to the recipe while reading** → unchanged. Read sections never flash during edit.

## Build order

1. ☑ Extract `useEditSections` from `EditView`; `EditView` uses it (no behaviour change).
2. ☑ `useScrollAnchor` + `useModeTransition` + `DimmedWhileEditing`.
3. ☑ Register anchor keys in read rows (`IngredientRow`/group card, `StepRow`) and edit rows (`EditIngredientRow`, `EditStepRow`), plus section wrappers.
4. ☑ `RecipePage.tsx` composing both forms; `index.tsx` renders it; `ReadView.tsx` deleted once unused.
5. ☑ `useEditDraft` runs its switches through `runTransition`; header disables buttons while `transitioning`.
6. ☑ Reset grocery mode, swaps and sheets on entering edit.

No new user-facing strings expected. If any are added, add them to all 7 locales.

## Verification

- `pnpm exec tsc --noEmit -p .` and eslint in `apps/mobile`: clean.
- On an iOS device, plus one Android check: walk edge cases 1–19, especially 2, 3, 9, 10 and 14.
- New-recipe screen: create a recipe end to end.
