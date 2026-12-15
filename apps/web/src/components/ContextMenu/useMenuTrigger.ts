import { useCallback, useState, type MouseEvent } from 'react'
import { CONTEXT_MENU_TRIGGER_ATTRIBUTE, toAnchor } from './helpers'
import type { ContextMenuAnchor } from './types'

/**
 * Open/close state for a button that opens a context menu below itself. Clicking the trigger
 * again toggles the menu closed (the menu treats its own trigger as inside).
 */
export const useMenuTrigger = () => {
  const [anchor, setAnchor] = useState<ContextMenuAnchor | null>(null)
  const isOpen = anchor !== null

  const close = useCallback(() => setAnchor(null), [])
  const toggle = useCallback((event: MouseEvent<HTMLElement>) => {
    const next = toAnchor(event.currentTarget.getBoundingClientRect())
    setAnchor((current) => (current ? null : next))
  }, [])

  return {
    anchor,
    isOpen,
    close,
    toggle,
    /** Spread on the trigger `<button>` of a menu. */
    triggerProps: {
      'aria-haspopup': 'menu' as const,
      'aria-expanded': isOpen,
      [CONTEXT_MENU_TRIGGER_ATTRIBUTE]: '',
      onClick: toggle,
    },
  }
}
