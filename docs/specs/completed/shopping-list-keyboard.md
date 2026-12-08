# Shopping list: keyboard done key, deleting empty items, input kept above the keyboard (mobile)

Scope: `apps/mobile/src/screens/ShoppingListScreen/`. This spec runs after `shopping-list-swipe-delete.md`, which also touches `index.tsx` and `ShoppingItemRow.tsx`. Build on top of that work.

## Current state
- `ItemTextEditor.tsx` (edit an existing item): `multiline`, `returnKeyType="done"`, `submitBehavior="blurAndSubmit"`. On blur or submit it calls `onEnd`, which leads to `useItemEditing.handleEditEnd`. An empty result is currently ignored, so the old text stays.
- `AddItemRow.tsx` (new item): single line, `returnKeyType="done"`, `blurOnSubmit={false}`. Submitting adds the item and keeps the keyboard open. The in-field "+" button also adds and refocuses.
- `index.tsx`: a `ScrollView` with `automaticallyAdjustKeyboardInsets` and `keyboardShouldPersistTaps="handled"`. Nothing scrolls the focused input into view when layout changes underneath it. After an add, the new row is inserted above the field, the field moves down, and it ends up behind the keyboard.

## Behaviour
1. **The return key is always a "done" checkmark, never a newline, in both inputs.**
   - Use `returnKeyType="done"` everywhere. On iOS 26 that key shows as a checkmark.
   - Neither input may ever insert a newline. The edit input can stay `multiline` so long items wrap, but it must strip any `\n` or `\r` in `onChangeText`, which also covers pasted text, and its return key must submit, never break a line.
   - Check how the installed RN version handles `returnKeyType` on a multiline iOS input with `submitBehavior="blurAndSubmit"`. If iOS still shows "return" for multiline, switch the edit input to single-line, so the checkmark key wins, and keep wrapping some other way only if that's cheap. Report which you chose and why.
2. **Pressing the checkmark ends editing and hides the keyboard.**
   - Edit input: commit and blur. The keyboard goes away.
   - Add input: add the trimmed text if it's non-empty, then close the add field and dismiss the keyboard. Remove `blurOnSubmit={false}` and the submit-and-stay behaviour from the keyboard key.
   - The in-field "+" button keeps today's behaviour: add the item, keep the field focused, keep the keyboard open. This is the fast multi-add path.
3. **Empty item deletes.** In `handleEditEnd`, if the trimmed text is empty, delete the item instead of keeping the old text. This applies to the checkmark and to blur. Use the same delete path as the swipe or trash button, so the delete is optimistic and goes to the server. Fire it once only: the editor's `endedRef` already guards against a double end, so keep that guarantee. In the add field, an empty submit just closes the field.
4. **The focused input always sits above the keyboard.**
   - Whenever an item editor or the add field is focused, it has to stay fully visible above the keyboard with a small margin of about 12pt. That covers: when the keyboard shows or changes height, when the input's own layout moves (for example a new item inserted above the add field after "+"), and when the add field opens near the bottom.
   - Add a hook, `useKeepFocusedInputVisible` in its own file, that owns this. Track the keyboard's top from `keyboardWillShow`/`keyboardDidShow` and `keyboardWillChangeFrame` (`endCoordinates.screenY`), and track the scroll offset through the ScrollView's `onScroll`, composed with any existing handlers. The focused input reports its frame through `measureInWindow` on focus and on its `onLayout`. When the input's bottom plus the margin falls below the keyboard's top, call `scrollTo` with the difference added to the offset, animated (not animated when reduced motion is on).
   - Pass the hook down through a small context or props, whichever matches the screen's existing patterns. Don't add a new dependency such as react-native-keyboard-controller.
   - Keep `automaticallyAdjustKeyboardInsets`, so the content can scroll far enough.
5. **Must not regress:**
   - the edit lock (`setEditing`), committing on unmount and the `endedRef` guard
   - drag-to-reorder
   - swipe-to-delete from the previous spec
   - `keyboardShouldPersistTaps`

No new user-facing strings.

## Verification
- In `apps/mobile`: `tsc --noEmit` and eslint must be clean, and any jest tests for this screen must pass.
- Give manual iOS test steps.
