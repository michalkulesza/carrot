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
  /** Align the menu's outer edge flush with the anchor's (no screen-margin clamp) while still opening just below it, or above when there is no room. */
  cornerAnchored?: boolean
  /** Distance between the anchor and the menu (default `MENU_ANCHOR_GAP`); row menus use 0 so the menu touches the row. */
  anchorGap?: number
  accessibilityLabel?: string
  /** Called once after the menu has fully closed, whether or not an item was chosen, before the chosen item's `onPress`. */
  onClose?: () => void
}
