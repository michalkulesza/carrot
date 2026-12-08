import type { SFSymbol } from 'expo-symbols'

export interface ContextMenuAnchor {
  x: number
  y: number
  width: number
  height: number
}

export interface ContextMenuItem {
  key: string
  label: string
  icon?: SFSymbol
  destructive?: boolean
  disabled?: boolean
  onPress: () => void
}
