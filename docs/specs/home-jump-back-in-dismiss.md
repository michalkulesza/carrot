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
