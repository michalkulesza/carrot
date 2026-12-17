import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import ContextMenuPanel from './ContextMenuPanel'
import {
  CONTEXT_MENU_TRIGGER_ATTRIBUTE,
  MENU_WIDTH,
  isOwnTrigger,
} from './helpers'
import { focusLayers } from '../../utils/focusLayers'
import { registerOpenMenu } from './openMenuRegistry'
import type {
  ContextMenuAction,
  ContextMenuAnchor,
  ContextMenuEntry,
  ContextMenuPlacement,
} from './types'

interface ContextMenuProps {
  items: ContextMenuEntry[]
  /** The ··· button's box, or a zero-size box at the cursor for right-click. */
  anchor: ContextMenuAnchor
  ariaLabel: string
  width?: number
  /** Sidebar menus: align left edges and open above / below / beside the anchor. */
  placement?: ContextMenuPlacement
  /** Element to refocus when the menu closes by keyboard or selection. Defaults to the focused element at open. */
  returnFocusTo?: HTMLElement | null
  onClose: () => void
}

export { CONTEXT_MENU_TRIGGER_ATTRIBUTE }

const isInsideMenu = (
  target: EventTarget | null,
  anchor: ContextMenuAnchor
) => {
  if (!(target instanceof Element)) return false
  if (target.closest('[data-context-menu]')) return true

  const trigger = target.closest(`[${CONTEXT_MENU_TRIGGER_ATTRIBUTE}]`)

  return (
    trigger !== null && isOwnTrigger(trigger.getBoundingClientRect(), anchor)
  )
}

/**
 * The web context menu from the "App - Menu" design: stone glass, icons left, cascading submenus
 * that flip near the screen edge, no dim. Mount it while open; unmount on `onClose`.
 */
const ContextMenu = ({
  items,
  anchor,
  ariaLabel,
  width = MENU_WIDTH,
  placement,
  returnFocusTo,
  onClose,
}: ContextMenuProps) => {
  const [previouslyFocused] = useState(
    () => returnFocusTo ?? (document.activeElement as HTMLElement | null)
  )
  const doneRef = useRef(false)

  const close = useCallback(
    (restoreFocus: boolean) => {
      if (doneRef.current) return

      doneRef.current = true
      onClose()
      if (restoreFocus && previouslyFocused?.isConnected)
        previouslyFocused.focus()
    },
    [onClose, previouslyFocused]
  )

  const handleSelect = useCallback(
    (action: ContextMenuAction, row: ContextMenuAnchor) => {
      if (doneRef.current || action.disabled || action.inert) return

      if (action.keepOpen) {
        action.onSelect?.({ anchor: row })

        return
      }

      // Close first so a rapid second click cannot run the action twice.
      close(true)
      action.onSelect?.({ anchor: row })
    },
    [close]
  )

  useEffect(() => {
    const handlePointerDown = (e: Event) => {
      if (!isInsideMenu(e.target, anchor)) close(false)
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' && e.key !== 'Tab') return

      // Capture phase: stopping Escape here keeps it from also closing a dialog the menu was
      // opened from (React Aria's modal listens through the React tree, portals included).
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
      }
      close(true)
    }
    const handleScroll = (e: Event) => {
      if (!isInsideMenu(e.target, anchor)) close(false)
    }
    const handleDismiss = () => close(false)
    const unregister = registerOpenMenu(handleDismiss)
    // Registered so overlays beneath know a menu is on top and leave Escape and Tab alone.
    const layer = focusLayers.push(false)

    document.addEventListener('pointerdown', handlePointerDown, true)
    document.addEventListener('contextmenu', handlePointerDown, true)
    document.addEventListener('keydown', handleKeyDown, true)
    window.addEventListener('scroll', handleScroll, {
      capture: true,
      passive: true,
    })
    window.addEventListener('resize', handleDismiss)
    window.addEventListener('blur', handleDismiss)

    return () => {
      unregister()
      focusLayers.remove(layer)
      document.removeEventListener('pointerdown', handlePointerDown, true)
      document.removeEventListener('contextmenu', handlePointerDown, true)
      document.removeEventListener('keydown', handleKeyDown, true)
      window.removeEventListener('scroll', handleScroll, true)
      window.removeEventListener('resize', handleDismiss)
      window.removeEventListener('blur', handleDismiss)
    }
  }, [close, anchor])

  return createPortal(
    <ContextMenuPanel
      entries={items}
      anchor={anchor}
      width={width}
      placement={placement}
      ariaLabel={ariaLabel}
      focusFirst
      onSelect={handleSelect}
    />,
    document.body
  )
}

export default ContextMenu
