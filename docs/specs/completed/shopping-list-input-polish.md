# Shopping list input polish

Status: done

## Context
User feedback on the mobile shopping list (`apps/mobile/src/screens/ShoppingListScreen`):
1. The orange plus button inside the "Add to <aisle>…" field is not aligned.
2. The add field appears with a fade + slide-from-top; it should only fade in.
3. The focused input sits right on top of the keyboard.
4. The keyboard differs between the add field (blue check "done" key) and the item editor (gray return key).
5. Clearing an item's text and pressing return (which deletes it) briefly shows "<my name> is editing" on
   the row before it disappears.

## Causes
1. Field is 44 pt with a 1 pt border; the 36 pt button leaves 4 pt above and below (border included), but
   `FIELD_PADDING_RIGHT = 6` + border puts it 7 pt from the right edge. The insets are uneven, so the button
   reads as off-centre. The radii are already concentric (14 field, 4 pt inset, 10 button).
2. `fieldEntering` in `motion.ts` animates `translateY: -6 → 0` alongside opacity.
3. `useKeepFocusedInputVisible` measures the `TextInput` itself. In the add field the text input is ~22 pt
   tall, centred in a 44 pt box, so the 12 pt margin is mostly eaten by the box's own padding and the
   visible field ends ~1 pt above the keyboard. The editor has the same issue with its underline wrap.
4. The editor is `multiline` (a `UITextView` on iOS); the add field is single-line (`UITextField`). Same
   `returnKeyType="done"`, different native class, different keyboard return key on iOS 26.
5. Presence includes the current user. `lockByItem` in `index.tsx` maps every presence entry, and
   `ShoppingItemRow` hides the lock only while `editing` is true. When editing ends, `editingId` clears
   immediately but the user's own presence entry stays until the server's "stop" broadcast comes back, so
   for that window the row renders as locked by yourself. The delete collapse animation makes it visible.
   (`PresenceBar` supports `currentUserId` but the screen never passes it, so your own chip shows too.)

## Changes
- **Plus alignment** (`styles.ts`): one `SUBMIT_INSET = 4` (outer edge to button, border included) used for
  the field's right padding (`SUBMIT_INSET - border`) and the button size (`FIELD_HEIGHT - 2 * SUBMIT_INSET`).
  Button radius stays concentric (`radius.control - SUBMIT_INSET`).
- **Fade only** (`motion.ts`): `fieldEntering` animates opacity only.
- **Keyboard margin** (`useKeepFocusedInputVisible.ts`, `FocusedInputContext.ts`, `AddItemRow.tsx`,
  `ItemTextEditor.tsx`): the tracker measures the visible field box (the add field's bordered `View`, the
  editor's underline wrap), not the bare `TextInput`. `KEYBOARD_MARGIN` becomes 20 pt from that box.
- **Same keyboard** (new `itemInputProps.ts`, both inputs): one shared set of TextInput props
  (`returnKeyType="done"`, `submitBehavior="blurAndSubmit"`, `keyboardType="default"`,
  `textContentType="none"`, `autoCapitalize="sentences"`, `autoCorrect`, `autoFocus`, selection colour).
  The editor becomes single-line like the add field, so both use the same native control and keyboard.
  Trade-off: a long item that wraps on the row edits on one scrolling line.
- **No self lock** (`index.tsx`): read the current user id from `useAuth()`. Leave the user's own presence
  entries out of `lockByItem`, and pass `currentUserId` to `PresenceBar`. A row is never locked for the
  user who holds the lock, so nothing shows between edit end and the server's "stop" broadcast.
