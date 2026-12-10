import { useLayoutEffect, useState, type RefObject } from 'react'
import { toAnchor } from '../ContextMenu/helpers'
import type { ContextMenuAnchor } from '../ContextMenu/types'

interface MenuAnchor {
  anchor: ContextMenuAnchor
  /** Element to refocus when the menu closes. */
  trigger: HTMLElement
}

/** Measures the trigger each time its menu opens (and when the sidebar folds or unfolds). */
export const useMenuAnchor = (
  open: boolean,
  folded: boolean,
  triggerRef: RefObject<HTMLElement | null>
) => {
  const [measured, setMeasured] = useState<MenuAnchor | null>(null)

  useLayoutEffect(() => {
    const trigger = triggerRef.current
    setMeasured(
      open && trigger
        ? { anchor: toAnchor(trigger.getBoundingClientRect()), trigger }
        : null
    )
  }, [open, folded, triggerRef])

  return measured
}
