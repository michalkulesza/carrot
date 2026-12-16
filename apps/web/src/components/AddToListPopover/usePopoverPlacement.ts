import { useLayoutEffect, useState, type RefObject } from 'react'
import type { ContextMenuAnchor } from '../ContextMenu/types'
import {
  placePopover,
  type PopoverPlacement,
  type PopoverPosition,
} from './placement'

/** Positions the panel next to the anchor, re-placing whenever its size changes. */
export const usePopoverPlacement = (
  panelRef: RefObject<HTMLDivElement | null>,
  anchor: ContextMenuAnchor,
  placement?: PopoverPlacement
): PopoverPosition | null => {
  const [position, setPosition] = useState<PopoverPosition | null>(null)

  useLayoutEffect(() => {
    const panel = panelRef.current
    if (!panel) return

    const place = () =>
      setPosition(
        placePopover(
          anchor,
          { width: panel.offsetWidth, height: panel.offsetHeight },
          { width: window.innerWidth, height: window.innerHeight },
          placement
        )
      )
    place()
    const observer = new ResizeObserver(place)
    observer.observe(panel)
    // A resize (rotation, the mobile keyboard) re-places the popover; it never closes it.
    window.addEventListener('resize', place)

    return () => {
      observer.disconnect()
      window.removeEventListener('resize', place)
    }
  }, [panelRef, anchor, placement])

  // Focus the dialog once placed so Tab starts inside it. Before that the panel is `invisible`,
  // and a browser refuses to focus an invisible element, so this waits for the first position.
  const placed = position !== null
  useLayoutEffect(() => {
    const panel = panelRef.current
    if (placed && panel && !panel.contains(document.activeElement))
      panel.focus({ preventScroll: true })
  }, [panelRef, placed])

  return position
}
