import type { TextInputProps } from 'react-native'
import { palette } from '../../theme'

// Shared by the add field and the item editor so both show the same native control and keyboard.
// submitBehavior differs per input: the add field stays open for the next item, the editor closes.
export const itemInputProps = {
  returnKeyType: 'done',
  keyboardType: 'default',
  textContentType: 'none',
  autoCapitalize: 'sentences',
  autoCorrect: true,
  autoFocus: true,
  selectionColor: palette.action,
} as const satisfies Partial<TextInputProps>
