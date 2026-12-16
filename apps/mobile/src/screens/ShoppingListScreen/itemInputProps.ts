import type { TextInputProps } from 'react-native'
import { palette } from '../../theme'

// Shared by the add field and the item editor so both show the same native control and keyboard.
export const itemInputProps = {
  returnKeyType: 'done',
  keyboardType: 'default',
  textContentType: 'none',
  autoCapitalize: 'sentences',
  autoCorrect: true,
  autoFocus: true,
  submitBehavior: 'blurAndSubmit',
  selectionColor: palette.action,
} as const satisfies Partial<TextInputProps>
