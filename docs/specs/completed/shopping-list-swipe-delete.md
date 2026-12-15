# Shopping list: one open swipe row, swipe again to delete (mobile)

Scope: `apps/mobile/src/screens/ShoppingListScreen/` only. The swipe lives in `ShoppingItemRow.tsx`, which uses the legacy `Swipeable` from react-native-gesture-handler.

## Problems
1. Several rows can show their delete button at once. Opening row B leaves row A open.
2. Deleting needs a tap on the trash button. iOS also lets you confirm by swiping again.

## Behaviour
1. **Only one row open at a time, across the whole list.** All aisle cards count as one list.
   - When a row starts opening, any other open row closes, animated.
   - Starting a list scroll also closes the open row.
   - Starting a text edit or ticking a checkbox on another row also closes it.
2. **A second swipe confirms the delete.**
   - From closed, a left swipe only opens the row to show the delete button, as it does today. However far the finger goes, it snaps to open on release and never deletes.
   - From open, dragging further left past a threshold arms the delete. Use about 50% of the row width, or the action width plus 80pt, whichever is larger. Pick one, name it as a constant and keep it.
   - While armed, the red action stretches to fill the revealed width, and a `selectionAsync` haptic fires once each time the threshold is crossed in either direction.
   - Releasing while armed animates the row off to the left and calls `onDelete(id)`.
   - Releasing before the threshold snaps back to open.
   - Tapping the trash button still deletes right away, as it does now.
3. **Repeat safety (CLAUDE.md).** `onDelete(id)` fires at most once per row instance. A tap during the full-swipe animation, or a double tap, must not call it twice. Use a ref guard.
4. **Must not regress:**
   - Drax drag-to-reorder through `DraxHandle`
   - the `locked` rows: no swipe actions while another user is editing
   - `swipeActiveRef`, which suppresses edit-on-tap during a swipe
   - the accessibility delete action
   - reduced motion: with reduced motion on, skip the slide-off animation and delete straight away

## Implementation notes
- Prefer migrating to `ReanimatedSwipeable` from `react-native-gesture-handler/ReanimatedSwipeable`; the package is on ^2.31. It exposes drag translation as a shared value and a `SwipeableMethods` ref (`close()`, `openRight()`), which makes the armed state and the full-width action straightforward. With `overshootRight`, the row can travel past the action width. The armed decision can then be made from the translation at release, for example in `onSwipeableWillOpen` or with a gesture end callback. Choose whichever is reliable and explain the choice in the report.
- Track open-row coordination in a small screen-level registry. Add a `SwipeRowCoordinator` context or hook in its own file, provided in `index.tsx`. Its shape is `register(id, methods)`, `notifyOpening(id)` (which closes the others) and `closeAll()`. Call `closeAll()` from the list's scroll-begin handler and from the edit-start and toggle paths.
- Find the existing haptics helper in the mobile app and reuse it rather than calling expo-haptics directly, if one exists.
- No new user-facing strings.
- Follow the file-organisation conventions: one component or hook per file, memoised callbacks, and styles in `styles.ts`.

## Verification
- In `apps/mobile`: `tsc --noEmit` and eslint must be clean, and any existing jest tests in this screen must pass.
- Describe the manual test steps for the user to run on iOS. Windows can't run the simulator.
