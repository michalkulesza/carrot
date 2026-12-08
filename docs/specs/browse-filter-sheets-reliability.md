# Browse filter sheets: reliable, snappy open/close

Status: in progress

## Problem

User report: "sometimes filters in Browse do not open, nothing happens when we tap Meal or Time; we need to
kill the app. When I tap ~20 times quickly on Time I see the card showing and hiding, but if I switch to Meal I
still see the Time card for a while before it switches."

## Root causes

### 1. Dead filter until app restart: our persistent sheets sit in gorhom's modal queue

`usePresentableSheet` mounts each Browse group sheet once (`BottomSheetModal.present()` at index -1) and keeps it
mounted, so every group sheet is registered in `BottomSheetModalProvider`'s sheets queue for as long as Browse is
alive. Every other `AppSheet` in the app uses gorhom's default `stackBehavior="switch"` (ActionMenuSheet and
PromptSheet from `DialogContext`, the dish-type thumbnail picker `SelectionDrawer`, AddToMealPlanSheet, ...).

When a `switch` modal is presented, the provider calls `minimize()` on the sheet at the top of the queue, which is a
closed Browse group sheet. gorhom's `handleMinimize` then sets `status = MINIMIZING` and calls `close()`, but the
sheet is already at the closed position, so `animateToPosition` exits early (`position === animatedPosition`) and
no callback ever arrives. The status stays `MINIMIZING` forever, and `BottomSheetModal.snapToIndex` silently
ignores every call while the status is `MINIMIZING`/`MINIMIZED`. Our `present()` never calls `ref.present()` again
(the sheet counts as already mounted), so nothing can clear the state: that filter pill does nothing until the
screen remounts, which in practice means killing the app.

It gets worse on blur: `release()` calls `dismiss()`, which on a `MINIMIZING` sheet sets `DISMISSING` and calls
`forceClose()`. That sets the internal `isForcedClosing` flag and then exits early for the same reason, so the
flag never resets and `BottomSheet.snapToIndex` itself is blocked forever. `ConvertedAmountSheet` and
`TaxonomyEditorSheet` use the same hook and can break the same way (e.g. after the ingredient swap or edit sheet
opens on the recipe screen).

### 2. Bookkeeping breaks when a closing sheet is reopened

`onClosed` fires when the close starts. Reopening the sheet mid-close reverses the animation, but gorhom fires
neither `onAnimate` nor `onChange` for it, because its current index never left 0. `indexRef` stays at "closed" and
`phase` stays at `'sliding'`, so the next close never calls `onClosed`. Draft filter changes are then lost and
`openGroup` stays set, which keeps the floating bar locked and the list animations off.

### 3. Switching feels slow and drops taps

- gorhom's backdrop catches touches until the close animation fully finishes (280 ms). A tap on another pill during
  that time only closes the current sheet again, and nothing else happens.
- The other sheets close at the normal 280 ms ease-out. Portals stack in mount order (dishType < meal < time ...),
  so the closing Time card is drawn on top of the opening Meal card and covers it until it has slid away.

## Design

### Queueless persistent sheet (`PersistentSheet`)

Persistent sheets (driven by `usePresentableSheet`) stop being `BottomSheetModal`s. A new `PersistentSheet`
component renders a plain `BottomSheet` into the modal provider's portal host:

- `const { hostName, containerLayoutState } = useBottomSheetModalInternal()` (exported by `@gorhom/bottom-sheet`)
- `<Portal hostName={hostName}><BottomSheet ... containerLayoutState={containerLayoutState} $modal /></Portal>`,
  the same as what `BottomSheetModal` renders, but with no queue registration. Other modals can no longer
  minimize, restore or dismiss it, and there is no `present`/`dismiss` status machine left to get stuck.
- `@gorhom/portal` (1.0.14, the exact version `@gorhom/bottom-sheet` depends on) becomes a direct dependency of
  `apps/mobile`.
- Mounting is plain React state owned by the hook (`mounted`). `prewarm` mounts it; `release` unmounts it once it
  is closed.
- Looks identical to `AppSheet`: the shared chrome (timing configs, detached, inset, style, background, handle,
  content clip, pan-down-to-close) is factored out of `AppSheet` and reused by both.
- Uses its own backdrop. It is touchable only while the sheet is meant to be open (`targetIndex >= 0`, a shared
  value the hook sets as soon as close starts), so the next tap on a pill gets through immediately instead of
  after 280 ms. Pressing it calls `sheet.close()`. The opacity follows `animatedIndex` exactly like `AppSheet`'s
  backdrop.

### `usePresentableSheet` rewrite: an explicit target state, so the latest tap wins

- `targetOpenRef` is the source of truth for what the user last asked for. `targetIndex`, a shared value (0 or
  -1), mirrors it for the backdrop.
- `present()` is idempotent while the target is open. Otherwise it sets the target to open, mounts the sheet if
  needed, calls `snapToIndex(0)` right away, and starts a per-frame retry loop. gorhom ignores `snapToIndex` until
  its layout is measured. The loop stops as soon as `animatedIndex` leaves the closed position (so it never fights
  a user's drag), when the target changes, or after 1500 ms of wall-clock time (time-based, so 120 Hz screens get
  the same budget). If it gives up, the target is reset and `onClosed` fires, so the next tap starts fresh.
- One arrival check about 700 ms after movement starts re-snaps once if the sheet never arrived. This keeps the
  existing guard against gorhom cancelling an open when content resizes.
- Arrival and full close are detected with a `useAnimatedReaction` on `animatedIndex` (crossing >= -0.01 means
  arrived, <= -0.99 means fully closed), not with gorhom's `onChange`. This also covers the reversed-animation case.
  `onOpened` fires once per open cycle.
- `hide({ fast })` / `close()`: if the target was open, it sets the target to closed and fires `onClosed` (once,
  when the close starts). It cancels the loop and timers. If the sheet is visible or was meant to be open, it calls
  `ref.close(fast ? sheetSwitchTiming : undefined)`.
- A gorhom-initiated close (pan down) is detected via `onAnimate(_, -1)` while the target is open. It is handled
  the same way: target closed, `onClosed`.
- `release()`: if the sheet is open or visible, it marks a pending release, hides fast, and unmounts on full close.
  Otherwise it unmounts now. This covers navigating away while a sheet is open.
- All returned functions are referentially stable (deps are refs and shared values only). Callbacks go through
  latest-value refs.

### Browse switching

- `handleOpenGroup` hides the other groups with `{ fast: true }` (new `sheetSwitchTiming`, about 140 ms
  ease-in). The old card is gone before the new one is mostly up, so a stale card no longer covers the new one.
- The haptic stays on the pill press (FilterPill already does `lightHaptic`). There is no extra haptic on
  open/close.

## Files

- `apps/mobile/package.json`, `pnpm-lock.yaml`: add `@gorhom/portal@1.0.14`
- `apps/mobile/src/components/ui/sheet.tsx`: shared chrome hook, `PersistentSheet`, its backdrop
- `apps/mobile/src/components/ui/usePresentableSheet.ts`: rewrite as described
- `apps/mobile/src/theme/motion.ts`: `sheetSwitchTiming`
- `apps/mobile/src/screens/BrowseScreen/GroupSheet.tsx`, `index.tsx`: use `PersistentSheet`, fast hide on switch
- `apps/mobile/src/components/ConvertedAmount/ConvertedAmountSheet.tsx`,
  `apps/mobile/src/components/taxonomy/TaxonomyEditorSheet.tsx`: use `PersistentSheet`

## Manual test checklist (device)

1. Browse: tap Time 20 times as fast as possible. Each tap toggles the sheet (open, then a backdrop tap closes it,
   then open ...). It ends in a clean state, never stuck half-open, and the next tap on any pill responds.
2. Open Time, then tap Meal right away (the first tap closes Time and the second opens Meal; tap quickly). Meal
   comes up immediately and Time is gone within about 150 ms. It never covers Meal.
3. Alternate Time, Meal, Time, Meal quickly 10 or more times. There is never more than one card at rest and never
   a stuck backdrop.
4. Regression for the dead-pill bug: long-press a recipe (action menu) and close it; long-press a dish-type tile
   (thumbnail picker) and close it; open a confirm prompt. Then tap every filter pill: each one opens. Repeat after
   switching tabs and coming back.
5. Change options in a sheet, then close by swiping down, by tapping the backdrop, and with "Show N results". The
   pills and list update every time. Reopen the sheet mid-close, change something, close: it still applies.
6. Clear inside a sheet, then close: the group is cleared. "Clear all" from the count line or empty state still
   works with no sheet open.
7. With a sheet open, background the app and come back: the sheet is still usable and closes normally.
8. Recipe detail: the converted-amount sheet (tap a converted quantity) and the "+ Edit tags" sheet still open and
   close, including after opening the ingredient swap or edit sheets first.
9. Cook mode: the converted-amount sheet works (it has its own modal provider).
