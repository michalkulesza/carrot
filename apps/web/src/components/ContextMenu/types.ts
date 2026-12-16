import type { ReactNode } from 'react'
import type { AnchorRect } from '../../utils/anchoredPlacement'

/** Viewport rectangle (same shape as DOMRect's edges). A zero-size box is a point, e.g. the cursor. */
export type ContextMenuAnchor = AnchorRect

/** Passed to `onSelect`: where the chosen row was, so a follow-up popover can open in its place. */
export interface ContextMenuSelectContext {
  anchor: ContextMenuAnchor
}

export interface ContextMenuAction {
  id: string
  label: string
  /** SVG path data on a 24x24 grid (stroke icon, drawn like the design's). */
  iconPath?: string
  /** Custom leading node (avatar, colour dot) shown instead of `iconPath`. */
  icon?: ReactNode
  /** Muted second line under the label. */
  subtitle?: string
  /** Non-interactive row (account header, status text): no hover, not focusable, never selected. */
  inert?: boolean
  /** Runs `onSelect` without closing the menu; the caller closes it (e.g. after an async switch). */
  keepOpen?: boolean
  /** Shows a spinner on the right instead of the check. */
  loading?: boolean
  destructive?: boolean
  disabled?: boolean
  /**
   * Shows the orange check on the right. Any boolean (even `false`) makes the row a checkable
   * menu item exposed with `aria-checked`: a radio by default, see `selection`.
   */
  checked?: boolean
  /**
   * With `checked`: `'radio'` (default) for one-of-many menus (language, sort, units), `'checkbox'`
   * for independent toggles (tags, filters). Sets `menuitemradio` or `menuitemcheckbox`.
   */
  selection?: 'radio' | 'checkbox'
  /** Muted value text on the right, e.g. "Metric". */
  trailing?: string
  /** Makes the row open a cascading submenu instead of running `onSelect`. */
  items?: ContextMenuEntry[]
  onSelect?: (context?: ContextMenuSelectContext) => void
}

export interface ContextMenuSeparator {
  id: string
  separator: true
}

/** Small caps header row with an optional message under it. */
export interface ContextMenuSectionTitle {
  id: string
  sectionTitle: string
  message?: string
}

/** A row with a segmented control (theme, units). Choosing an option does not close the menu. */
export interface ContextMenuInlineChoice {
  id: string
  label: string
  iconPath?: string
  options: { id: string; label: string }[]
  value: string
  onChange: (id: string) => void
}

export type ContextMenuEntry =
  | ContextMenuAction
  | ContextMenuSeparator
  | ContextMenuSectionTitle
  | ContextMenuInlineChoice

export type ContextMenuPlacement =
  | 'below-end'
  | 'below-start'
  | 'above-start'
  | 'right-start'

export const isSeparator = (
  entry: ContextMenuEntry
): entry is ContextMenuSeparator => 'separator' in entry

export const isSectionTitle = (
  entry: ContextMenuEntry
): entry is ContextMenuSectionTitle => 'sectionTitle' in entry

export const isInlineChoice = (
  entry: ContextMenuEntry
): entry is ContextMenuInlineChoice => 'options' in entry

export const isAction = (entry: ContextMenuEntry): entry is ContextMenuAction =>
  !isSeparator(entry) && !isSectionTitle(entry) && !isInlineChoice(entry)
