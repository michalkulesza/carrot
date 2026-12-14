import type { SymbolViewProps } from 'expo-symbols'

export type ContextMenuIcon = SymbolViewProps['name']

export interface ContextMenuAnchor {
  x: number
  y: number
  width: number
  height: number
}

export interface ContextMenuSubmenu {
  title: string
  items: ContextMenuItem[]
}

export interface ContextMenuItem {
  key: string
  label: string
  subtitle?: string
  icon?: ContextMenuIcon
  iconColor?: string
  dotColor?: string
  value?: string
  checked?: boolean
  destructive?: boolean
  disabled?: boolean
  sectionStart?: boolean
  submenu?: ContextMenuSubmenu
  onPress?: () => void
}

export interface ContextMenuBanner {
  icon: ContextMenuIcon
  title: string
  subtitle?: string
  actionLabel: string
  onPress: () => void
}

export interface ContextMenuRequest {
  anchor?: ContextMenuAnchor
  title?: string
  message?: string
  items: ContextMenuItem[]
  tip?: string
  banner?: ContextMenuBanner
  wide?: boolean
  /** Open from the anchor's own corner (menu top edge at the anchor top, outer edge flush with the anchor's outer edge) instead of below it with a gap and screen margin. */
  cornerAnchored?: boolean
  accessibilityLabel?: string
  /** Called once after the menu has fully closed, whether or not an item was chosen, before the chosen item's `onPress`. */
  onClose?: () => void
}
