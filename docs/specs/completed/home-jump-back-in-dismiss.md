# Home: dismiss "Jump back in" rows

User request: "in home screen when we have jump back in, add possibility to dismiss/remove it, maybe on swipe left?"

## Behaviour

- Each row in Home's **Jump back in** card (cook-mode resume row and last-viewed row) can be dismissed by
  swiping it left, the same way shopping list items are deleted:
  - a short swipe reveals a trailing action button; tapping it dismisses the row;
  - a long swipe (past the arm distance) dismisses on release, with the same haptic tick and swipe-off;
  - only one row is open at a time.
- The action is a non-destructive "Dismiss": neutral gray fill (`colors.gray`, iOS systemGray; `palette` has no gray) with a white `xmark` icon,
  labelled `common.dismiss` (existing key, already translated in all 7 locales).
- VoiceOver: each row exposes a custom accessibility action "Dismiss" (`common.dismiss`), like the shopping
  list's "Delete" action. It sits on the row's thumbnail button (making the whole row one accessible element
  would hide the Open/Resume button), mirroring how shopping puts it on the item text.
- The row animates out with `CardRowList`'s existing exit/layout animation; when the last row is
  dismissed the whole section disappears.
- Repeated swipes/taps are safe: the swipe hook fires its callback once per row, and the storage operation is
  idempotent (dismissing an entry that is already gone is a no-op).

## Persistence

Recent activity is already device-local (`AsyncStorage` key `recent-activity:v1`, mirrored into the
`['recentActivity']` React Query cache) and never reaches the backend, so dismissal is local too: no API or
schema change.

Dismissing **removes the entry** from recent activity rather than storing a separate "dismissed" flag. That
gives "stays dismissed until there is new activity" for free: the row only comes back when the user views a
recipe or advances a cook session again, which writes a fresh entry.

- Dismiss a `viewed` row for recipe R: clear `lastViewed` if it is R.
- Dismiss a `cook` row for recipe R: clear `cook` if it is R, and also `lastViewed` if it is R (otherwise the
  hidden last-viewed row for the same recipe would pop up in its place).
- The saved cook-mode step (`cook-step` storage) is kept, so starting cook mode again still resumes where the
  user left off; dismissal only affects the Home shortcut.
- Writes to `recent-activity:v1` are serialised through one promise queue so two quick dismissals (or a
  dismissal racing a cook-step write) cannot overwrite each other. The query cache is updated immediately
  (optimistically) so the row disappears without waiting for storage.

## Shared swipe code

The shopping list's swipe pieces move to `apps/mobile/src/components/swipeRow/` and are generalised so both
screens use them; shopping list behaviour stays identical.

- `SwipeRowCoordinator.ts` and `useCreateSwipeRowCoordinator.ts`: moved unchanged.
- `useSwipeAction.ts` (was `useSwipeToDelete`): `phase: RowPhase` becomes `collapsing: boolean`
  (shopping passes `phase === 'collapsing' || phase === 'removing'`); `onDelete` becomes `onAction`; action
  width, swipe-off duration and easing are local constants with the same values.
- `SwipeAction.tsx` (was `DeleteAction`): takes `icon` and `color`; shopping passes `trash` / `palette.error`.

## Layout

The jump-back card's horizontal padding moves into the row, so the revealed action sits flush with the
card's rounded edge (the card already clips). Divider insets are kept as before.

## Follow-up: J2 · Better swipe, no bounce, one-or-two swipes

User feedback: "theres weird bouncy animations on them remove that, and then we have new design J2 · Better
swipe. make it so one long swipe can remove it too, or two swipes, add vibrations to it".

Design source: the "J2 · Better swipe" artboard in the design canvas (`Mobile - Home Screen`, section
"Jump back in — dismissing it"): "Keep the swipe, but make it pretty: the card slides and a separate rounded
'Hide' tile appears with an icon and label. No grey block."

- **Each row is its own rounded card** (`radius.card`, `palette.card`), stacked with a small gap, instead of
  rows sharing one card with dividers. The whole card slides when swiped.
- **Hide tile:** a separate rounded tile (96 pt wide, `radius.card`) sitting 8 pt to the right of the sliding
  card, filling the row height, with an `xmark` icon above a "Hide" label (12.5 pt, semibold). Colours follow
  the design's warm red-on-dark-red: `palette.errorBg` fill, `palette.error` icon and text, which gives the
  same look in dark mode and a light pink/red tile in light mode. While the full swipe is armed, the tile
  stretches left to fill the space the card has left (same idea as the shopping list fill).
- **New string** `home.hideJumpBack` ("Hide") in all 7 locales; used for the tile label, its accessibility
  label and the VoiceOver custom action (replacing `common.dismiss` here).
- **Removal gestures:**
  - one long swipe from closed past the arm distance removes on release;
  - a short swipe reveals the tile; then either tapping the tile or a second swipe past the arm distance
    removes it.
  The shared hook gets a backwards-compatible `armFromClosed` option (default `false`, so the shopping list is
  unchanged) and an `actionWidth` option (default 72).
- **Haptics:** selection tick each time the drag crosses the arm threshold (both ways, existing behaviour);
  a light impact once when a short swipe settles open and reveals the Hide tile (not on a full swipe, and not
  again when an already-open row settles open); a heavy impact when the row is actually removed (tile tap,
  full swipe or VoiceOver action).
- **No bounce:** the springs came from the row enter/layout animations (`rowEnter` / `rowLayout`, spring-based
  in `theme/motion.ts`). The Jump back in rows now use the timing-based `listEntering` / `listLayout` and the
  timing-based `rowExiting`. The swipeable's own spring already clamps overshoot.
