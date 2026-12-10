import { useEffect, useRef, type RefObject } from 'react'
import { registerOpenMenu } from '../ContextMenu/openMenuRegistry'

/** Put on the button that opens the popover so pressing it again toggles instead of reopening. */
export const ADD_TO_LIST_TRIGGER_ATTRIBUTE = 'data-add-to-list-trigger'

const FOCUSABLE =
  'button:not(:disabled), [href], input:not(:disabled), [tabindex]:not([tabindex="-1"])'

/**
 * Dismissal, focus trap and focus return for the popover. Opening it closes any open context menu
 * (and vice versa) through the shared registry.
 */
export const usePopoverBehavior = (
  panelRef: RefObject<HTMLDivElement | null>,
  onClose: () => void
) => {
  const onCloseRef = useRef(onClose)

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    const returnTo = document.activeElement as HTMLElement | null
    let closed = false
    const close = (restoreFocus: boolean) => {
      if (closed) return
      closed = true
      onCloseRef.current()
      if (restoreFocus && returnTo?.isConnected) returnTo.focus()
    }
    const isInside = (target: EventTarget | null) =>
      target instanceof Node && panelRef.current?.contains(target) === true

    // The trigger toggles the popover itself, so a press on it is not an outside click.
    const isTrigger = (target: EventTarget | null) =>
      target instanceof Element &&
      target.closest(`[${ADD_TO_LIST_TRIGGER_ATTRIBUTE}]`) !== null
    const handlePointerDown = (e: Event) => {
      if (!isInside(e.target) && !isTrigger(e.target)) close(false)
    }
    const handleScroll = (e: Event) => {
      if (!isInside(e.target)) close(false)
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        close(true)

        return
      }
      if (e.key !== 'Tab') return

      const focusable = Array.from(
        panelRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []
      )
      if (focusable.length === 0) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      const active = document.activeElement
      if (!isInside(active)) {
        e.preventDefault()
        first.focus()
      } else if (e.shiftKey && active === first) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && active === last) {
        e.preventDefault()
        first.focus()
      }
    }
    const dismiss = () => close(false)
    const unregister = registerOpenMenu(dismiss)

    document.addEventListener('pointerdown', handlePointerDown, true)
    document.addEventListener('contextmenu', handlePointerDown, true)
    document.addEventListener('keydown', handleKeyDown, true)
    window.addEventListener('scroll', handleScroll, true)
    window.addEventListener('resize', dismiss)

    return () => {
      unregister()
      document.removeEventListener('pointerdown', handlePointerDown, true)
      document.removeEventListener('contextmenu', handlePointerDown, true)
      document.removeEventListener('keydown', handleKeyDown, true)
      window.removeEventListener('scroll', handleScroll, true)
      window.removeEventListener('resize', dismiss)
      // Closed by the owner (e.g. after adding): still hand focus back.
      if (!closed && returnTo?.isConnected) returnTo.focus()
    }
  }, [panelRef])
}
