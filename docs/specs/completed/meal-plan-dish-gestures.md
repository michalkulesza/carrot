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

## Revision 2: tap swallowing and in-app context menu

Device testing showed two problems:
- The recipe opened after a hold-release and after a drop, because RN `Pressable.onPress` is not cancelled by the RNGH pan.
- The full-screen `ActionSheetIOS` menu felt wrong.

**Tap.** The row's tap is an RNGH `Gesture.Tap` (`maxDuration` under the hold time, `maxDistance` = slop), composed with the pan via `Gesture.Exclusive(pan, tap)`. VoiceOver uses the `activate` and `longpress` accessibility actions.

**Context menu.** The native `UIContextMenuInteraction` (`@react-native-menu/menu`) takes over the touch once it shows, so it cannot turn into our gesture-handler drag. We therefore render our own iOS-style menu:
- When the hold activates, the menu fades and scales in, anchored to the row: below it, or above it if there is no room. The lift haptic fires.
- If the finger keeps holding and moves past the slop, the menu fades out and the drag preview takes over (the existing drag).
- If the finger is released without moving, the menu stays open. Tapping an item runs it once (guarded against repeated taps) and closes the menu. Tapping outside closes it.
- Items: View recipe (recipe entries only), Move to… (the existing day picker), and Remove (destructive).
- The menu is bordered with `palette.outlineSubtle` and has no shadow. Dark mode comes from palette tokens.

## Revision 3: reusable "Carrot menu" (design M1 · Glass list)

The source is the design canvas, `Mobile - Meal Plan` → "Carrot menu — M1 · Glass list, dark + light":
- **Layout:** frosted glass blocks, 262 wide with 8 between blocks. Destructive actions sit in their own block.
- **Blocks:** radius 14 pt (`radius.control`, matching the "Add a dish" button), overflow hidden, blur 24 with a tint (dark `rgba(44,38,34,0.78)`, light `rgba(255,255,255,0.86)`), and a 0.5px inner ring (dark `rgba(255,255,255,0.12)`, light `rgba(28,28,30,0.1)`).
- **Shadow:** dark `0 24 48 -12 rgba(0,0,0,0.7)`; light is a warm shadow, `0 24 48 -14 rgba(40,30,20,0.35)`.
- **Rows:** padding 15/18 with gap 14. Label on the left, 16pt weight 500. Icon on the right, 19pt. 0.5px separators (dark `rgba(255,255,255,0.07)`, light `rgba(28,28,30,0.08)`).
- **Pressed row:** dark `rgba(255,255,255,0.11)`, light `rgba(28,28,30,0.07)`.
- **Destructive colour:** dark `#FF8A7A`, light `#C8372D`.
- **No backdrop dim.**

The component lives at `apps/mobile/src/components/ContextMenu/`. Its job is to place the menu against a measured anchor, dismiss it, and handle haptics, VoiceOver and repeated taps. The meal plan dish menu uses it. The design also shows "Swap dish" and "Add to shopping list" rows; those are not implemented here.
