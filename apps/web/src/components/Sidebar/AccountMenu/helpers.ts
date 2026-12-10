export const POPOVER_WIDTH = 280
const POPOVER_GAP = 8
const VIEWPORT_MARGIN = 8

export const ITEM_CLASS =
  'flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left text-sm text-ink cursor-pointer transition-colors motion-reduce:transition-none hover:bg-sidebar-hover focus-visible:bg-sidebar-hover focus-visible:outline-none'

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), Math.max(min, max))

/**
 * The popover's bottom-left corner sits just above the anchor's top-left corner,
 * extending up and to the right, then is clamped inside the viewport.
 */
export const getPopoverPosition = (rect: DOMRect) => {
  const bottom = clamp(
    window.innerHeight - rect.top + POPOVER_GAP,
    VIEWPORT_MARGIN,
    window.innerHeight - 2 * VIEWPORT_MARGIN
  )

  return {
    bottom,
    left: clamp(
      rect.left,
      VIEWPORT_MARGIN,
      window.innerWidth - POPOVER_WIDTH - VIEWPORT_MARGIN
    ),
    maxHeight: window.innerHeight - bottom - VIEWPORT_MARGIN,
  }
}

const FOCUS_TARGETS = '[role="menuitem"], [role="radiogroup"]'

const getFocusTarget = (element: HTMLElement) => {
  if (element.getAttribute('role') !== 'radiogroup') return element

  return (
    element.querySelector<HTMLElement>('[role="radio"][aria-checked="true"]') ??
    element.querySelector<HTMLElement>('[role="radio"]')
  )
}

/** Menu items plus one focus stop per segmented control, in DOM order. */
export const getMenuFocusTargets = (menu: HTMLElement | null) =>
  Array.from(menu?.querySelectorAll<HTMLElement>(FOCUS_TARGETS) ?? [])
    .map(getFocusTarget)
    .filter((element): element is HTMLElement => element !== null)

export const isInRadioGroup = (element: EventTarget | null) =>
  element instanceof HTMLElement &&
  element.closest('[role="radiogroup"]') !== null
