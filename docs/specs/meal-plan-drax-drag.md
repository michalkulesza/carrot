# Meal plan drag-to-move on react-native-drax

Status: implemented, awaiting device verification. Scope: `apps/mobile` only.

## Goal

The Meal plan screen moves dishes between days with the same drag library as the Shopping list (`react-native-drax`, patched), with the same lifted-card look, and the custom gesture-handler/Reanimated implementation is removed.

## Current behaviour (custom, `useDragToMove.ts`)

- Dishes can only be moved to another day (no reordering within a day, no meal slots). Drop target = the day card under the finger; it gets an action-coloured border; the source day is never highlighted.
- Long press (300 ms) on a dish row: medium haptic and the row context menu opens immediately (`ROW_MENU` preset: View recipe, Move to..., Remove). Moving more than 10 px while holding lifts the row: the menu closes, the source row ghosts (opacity .35) and a floating preview follows the finger. Releasing without moving leaves the menu open. Quick tap (< 300 ms) opens the recipe (or the menu for a quick meal without a recipe).
- Entering a different day: selection haptic. Drop on a different day: success haptic and `moveEntry` mutation via `useDishActions.handleMove` (optimistic, alert on error, success haptic on success). Drop anywhere else (same day, header/tab bar area, outside): no-op.
- The header/tab bar zones (`insets.top` / `insets.bottom`) never count as a drop target.
- Auto-scroll: a frame callback scrolls the list while the finger is within 80 px of the uncovered top/bottom edge.
- Pending (optimistic) entries cannot be dragged or tapped.
- Accessibility: activate and "dish options" actions; no drag action.

## Target behaviour (Drax)

- `DraxProvider` wraps the screen; `DraxScrollView` replaces the animated scroll view (offset-aware measurement of the day cards); its built-in jumpy auto-scroll is disabled (thresholds out of range) and the shared smooth `useDragAutoScroll` (moved from the shopping folder to `src/hooks`) is driven from a monitoring `DraxView` around the scroll view, exactly like the shopping board.
- Each `DishRow` is a draggable `DraxView` (`longPressDelay` 300, payload `{ entryId, fromIso }`, `draggable` off while pending). Taps are handled by a `Pressable` inside; a press that follows a drag start is ignored.
- Each `DayCard` is a receptive `DraxView` (`acceptsDrag` rejects its own day, so the source day never highlights); `receivingStyle` draws the action border; enter gives the selection haptic; drop returns the `None` snap preset (the row has already moved optimistically) and calls `handleMove`.
- Drag start: medium haptic, scroll locked (as on shopping), row context menu opens (unchanged behaviour); the first `onDrag` update more than 10 px from the start closes it (the old "lift" moment). `draggingStyle` ghosts the source row.
- Hover preview: shared "drag lift" look (`src/components/ui/dragLift.ts`: scale 1.03, hairline ring, `menuShadow` offset 8 / radius 16, resolved tones because the hover mounts outside the tree). Shopping can adopt the same file later (not changed here).
- Drops are ignored while the finger is over the header/tab bar zones and while a move for the same entry is in flight (no duplicate mutations).

## Deleted

`useDragToMove.ts`, `DragPreview.tsx`, `PREVIEW_HEIGHT`, `dragPreview`/gesture-handler usage in the meal plan screen, the animated scroll handler and drop-target state in `index.tsx`. No locale keys become unused (`mealPlan.dragHint` is still the row hint).

## Known differences

Drop detection in the covered zones is enforced at drop time, but the day card under the header can still flash its border while the finger is there.
