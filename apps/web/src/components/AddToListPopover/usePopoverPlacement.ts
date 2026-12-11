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

    return () => observer.disconnect()
  }, [panelRef, anchor, placement])

  // Focus the dialog once placed so Tab starts inside it.
  useLayoutEffect(() => {
    panelRef.current?.focus({ preventScroll: true })
  }, [panelRef])

  return position
}
