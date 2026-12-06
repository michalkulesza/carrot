export const POPOVER_WIDTH = 280
const POPOVER_GAP = 8

export const ITEM_CLASS =
  'flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left text-sm text-ink transition-colors hover:bg-surface-card focus-visible:bg-surface-card focus-visible:outline-none aria-disabled:cursor-default aria-disabled:opacity-60'

export const getPopoverPosition = (rect: DOMRect, folded: boolean) =>
  folded
    ? { top: rect.top, left: rect.right + POPOVER_GAP }
    : { top: rect.bottom + POPOVER_GAP, left: rect.left }

export const getMenuItems = (menu: HTMLElement | null) =>
  Array.from(
    menu?.querySelectorAll<HTMLElement>(
      '[role^="menuitem"]:not([aria-disabled="true"])'
    ) ?? []
  )
