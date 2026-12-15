import { createContext, useContext, type RefObject } from 'react'
import type { View } from 'react-native'

export type FocusedInputRef = RefObject<View | null>

export interface FocusedInputTracker {
  onFocus: (input: FocusedInputRef) => void
  onLayout: (input: FocusedInputRef) => void
  onBlur: (input: FocusedInputRef) => void
}

const NOOP_TRACKER: FocusedInputTracker = {
  onFocus: () => {},
  onLayout: () => {},
  onBlur: () => {},
}

export const FocusedInputContext = createContext<FocusedInputTracker>(NOOP_TRACKER)

export const useFocusedInputTracker = () => useContext(FocusedInputContext)
