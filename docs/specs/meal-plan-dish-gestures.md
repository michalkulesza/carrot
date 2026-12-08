# Meal plan dish gestures: tap opens recipe, hold opens menu, hold + move drags

## Goal

On the mobile meal plan (`apps/mobile/src/screens/MealPlanScreen`), a dish assigned to a day
responds to three gestures:

| Gesture | Result |
| --- | --- |
| Tap | Open the recipe (`/recipe/[id]`). Quick meals (no recipe) open the action menu instead. |
| Hold (long press), release without moving | Open the action menu (Move to…, Remove; View recipe kept for recipe entries). |
| Hold, then move | Lift the dish and drag it to another day (existing drag-to-move). |

The floating drag preview drops its shadow (renders as a white glow in dark mode) and uses the
same 1px `palette.outlineSubtle` border as the secondary "Add more" button (`styles.addMoreButton`).

## Design

- One gesture handles hold and hold + move: the existing `Gesture.Pan().activateAfterLongPress(300)`.
  On activation (hold) it records the start pointer position and fires the lift haptic, but shows
  nothing: the floating preview, source-row ghost, hover and auto-scroll only start once the finger
  travels past a small slop (~10 pt), and from then on it stays a drag. On end:
  - drag started and a different day is hovered → drop (existing behaviour);
  - drag never started → open the action menu via `runOnJS` (no visual flash before the menu);
  - otherwise (dropped on own day / nowhere) → nothing.
  The menu opens on release, not at lift, because a modal action sheet at lift would cancel the drag.
- Tap stays on `Pressable.onPress`; moving the finger before 300 ms still fails the pan and lets the
  list scroll.
- `useDishActions` exposes `handleDishPress` (tap: recipe or menu fallback) and `openDishMenu`
  (the current action sheet). The repeated-tap guard: router push is idempotent enough per tap, but
  ignore a second tap while a navigation from this screen is in flight (short grace period).
- Accessibility: hint text updated in all 7 locales; add an `accessibilityActions` "longpress"
  (named via `accessibilityActions`/`onAccessibilityAction`) that opens the menu.

## Out of scope

Ordering dishes within the same day: the backend move API only takes a target date.
