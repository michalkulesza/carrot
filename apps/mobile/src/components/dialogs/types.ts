import type { TextInputProps } from 'react-native'

export interface PromptOptions {
  title: string
  message?: string
  placeholder?: string
  defaultValue?: string
  confirmLabel?: string
  destructive?: boolean
  // Hides what is typed (passwords).
  secure?: boolean
  keyboardType?: TextInputProps['keyboardType']
  autoCapitalize?: TextInputProps['autoCapitalize']
  textContentType?: TextInputProps['textContentType']
}

export type PromptFn = (options: PromptOptions) => Promise<string | null>
