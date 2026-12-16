import { useEffect, useRef, type RefObject } from 'react'
import { registerOpenMenu } from '../ContextMenu/openMenuRegistry'
import { useDialogFocus } from '../../hooks/useDialogFocus'

/** Put on the button that opens the popover so pressing it again toggles instead of reopening. */
export const ADD_TO_LIST_TRIGGER_ATTRIBUTE = 'data-add-to-list-trigger'

/**
 * Modality, dismissal and focus handling for the popover. Opening it closes any open context menu
 * (and vice versa) through the shared registry.
 *
 * `useDialogFocus` makes the page behind inert (the popover is `aria-modal`), wraps Tab, closes on
 * Escape and returns focus to the opener. Here we add the pointer and scroll dismissal. The
 * popover deliberately does NOT close on window resize: a mobile on-screen keyboard resizes the
 * viewport, and that must not dismiss it (the placement hook re-places it instead).
 *
 * Focus is not moved on open (`autoFocus: false`): the placement hook focuses the dialog itself
 * once it is positioned, so Tab starts inside it without landing on the servings stepper.
 */
export const usePopoverBehavior = (
  panelRef: RefObject<HTMLDivElement | null>,
  onClose: () => void
) => {
  useDialogFocus(panelRef, { isOpen: true, onClose, autoFocus: false })

  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    let closed = false
    const close = () => {
      if (closed) return

      closed = true
      onCloseRef.current()
    }
    const isInside = (target: EventTarget | null) =>
      target instanceof Node && panelRef.current?.contains(target) === true

    // The trigger toggles the popover itself, so a press on it is not an outside click.
    const isTrigger = (target: EventTarget | null) =>
      target instanceof Element &&
      target.closest(`[${ADD_TO_LIST_TRIGGER_ATTRIBUTE}]`) !== null
    const handlePointerDown = (e: Event) => {
      if (!isInside(e.target) && !isTrigger(e.target)) close()
    }
    const handleScroll = (e: Event) => {
      if (!isInside(e.target)) close()
    }
    const unregister = registerOpenMenu(close)

    document.addEventListener('pointerdown', handlePointerDown, true)
    document.addEventListener('contextmenu', handlePointerDown, true)
    window.addEventListener('scroll', handleScroll, true)

    return () => {
      unregister()
      document.removeEventListener('pointerdown', handlePointerDown, true)
      document.removeEventListener('contextmenu', handlePointerDown, true)
      window.removeEventListener('scroll', handleScroll, true)
    }
  }, [panelRef])
}
