import { useCallback, useEffect, useRef, type PointerEvent } from 'react'

const LONG_PRESS_MS = 500
const MOVE_TOLERANCE_PX = 10

/**
 * Touch long-press, for opening context menus where `contextmenu` never fires (iOS Safari).
 * Only touch pointers count; the click that follows a long press is swallowed. Spread the result
 * on the element and add `LONG_PRESS_TARGET_CLASS` to stop the native callout and text selection.
 */
export const useLongPress = (onLongPress: (x: number, y: number) => void) => {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const origin = useRef<{ x: number; y: number } | null>(null)
  const fired = useRef(false)
  const callback = useRef(onLongPress)
  useEffect(() => {
    callback.current = onLongPress
  })

  const cancel = useCallback(() => {
    clearTimeout(timer.current)
    origin.current = null
  }, [])

  useEffect(() => cancel, [cancel])

  const onPointerDown = useCallback(
    (event: PointerEvent) => {
      fired.current = false
      if (event.pointerType !== 'touch' || !event.isPrimary) return

      cancel()
      const start = { x: event.clientX, y: event.clientY }
      origin.current = start
      timer.current = setTimeout(() => {
        fired.current = true
        origin.current = null
        callback.current(start.x, start.y)
      }, LONG_PRESS_MS)
    },
    [cancel]
  )

  const onPointerMove = useCallback(
    (event: PointerEvent) => {
      const start = origin.current
      if (!start) return

      if (
        Math.hypot(event.clientX - start.x, event.clientY - start.y) >
        MOVE_TOLERANCE_PX
      )
        cancel()
    },
    [cancel]
  )

  const onClickCapture = useCallback((event: React.MouseEvent) => {
    if (!fired.current) return

    fired.current = false
    event.preventDefault()
    event.stopPropagation()
  }, [])

  return {
    onPointerDown,
    onPointerMove,
    onPointerUp: cancel,
    onPointerCancel: cancel,
    onClickCapture,
  }
}

/** No iOS callout / text selection while the finger rests on a long-press target. */
export const LONG_PRESS_TARGET_CLASS =
  'select-none [-webkit-touch-callout:none]'

export type LongPressHandlers = ReturnType<typeof useLongPress>
