import { useCallback, useEffect, useRef } from 'react'
import type { DragEvent } from 'react'
import { CONTEXT_MENU_TRIGGER_ATTRIBUTE } from '../../components/ContextMenu'

// Loaded up front: a drag image that is still loading falls back to the browser's own.
const BLANK_IMAGE = new Image()
BLANK_IMAGE.src =
  'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'

/** A fixed-size, inert clone of `source` for <body>; it never receives pointer or drop events. */
const cloneForDrag = (source: HTMLElement, width: number) => {
  const copy = source.cloneNode(true) as HTMLElement
  copy.removeAttribute('data-dish-entry')
  copy.removeAttribute(CONTEXT_MENU_TRIGGER_ATTRIBUTE)
  copy.setAttribute('aria-hidden', 'true')
  copy.inert = true
  copy.classList.add(
    'pointer-events-none',
    'fixed',
    'left-0',
    'top-0',
    'z-popup'
  )
  copy.style.width = `${width}px`

  return copy
}

/**
 * Browsers always draw the native drag image translucent, so this hides it and moves an opaque
 * copy of the dragged element with the pointer instead. The copy lives outside React, so following
 * the pointer renders nothing. It goes away on drop, on drag end and on unmount. An element with no
 * background of its own passes one as `surface` (a single class), so the copy is solid.
 */
export const useDragCopy = () => {
  const removeRef = useRef<(() => void) | null>(null)

  const hideDragCopy = useCallback(() => {
    removeRef.current?.()
    removeRef.current = null
  }, [])

  const showDragCopy = useCallback(
    (event: DragEvent<HTMLElement>, surface?: string) => {
      hideDragCopy()
      event.dataTransfer.setDragImage(BLANK_IMAGE, 0, 0)

      const source = event.currentTarget
      const { left, top, width } = source.getBoundingClientRect()
      const grabX = event.clientX - left
      const grabY = event.clientY - top
      const copy = cloneForDrag(source, width)
      if (surface) copy.classList.add(surface)

      const follow = ({ clientX, clientY }: MouseEvent) => {
        copy.style.transform = `translate(${clientX - grabX}px, ${clientY - grabY}px)`
        copy.hidden = false
      }
      // No position is reported outside the window, so don't leave the copy behind at its edge.
      const handleLeave = (leave: globalThis.DragEvent) => {
        if (!leave.relatedTarget) copy.hidden = true
      }

      follow(event.nativeEvent)
      document.body.append(copy)

      const listeners = new AbortController()
      const options = { capture: true, signal: listeners.signal }
      document.addEventListener('dragover', follow, options)
      document.addEventListener('dragleave', handleLeave, options)
      // A drop can unmount the source before its own dragend fires.
      document.addEventListener('drop', hideDragCopy, options)
      removeRef.current = () => {
        listeners.abort()
        copy.remove()
      }
    },
    [hideDragCopy]
  )

  useEffect(() => hideDragCopy, [hideDragCopy])

  return { showDragCopy, hideDragCopy }
}
