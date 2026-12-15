import { useCallback, useRef } from 'react'
import type { GestureResponderEvent, View } from 'react-native'
import type { ContextMenuAnchor } from '../components/ContextMenu'

/** Returns a ref for a `collapsable={false}` view and a function that reports its window rect to `callback`. */
export const useMeasuredAnchor = <T extends View = View>(callback: (anchor: ContextMenuAnchor) => void) => {
  const ref = useRef<T>(null)
  const measure = useCallback(() => {
    ref.current?.measureInWindow((x, y, width, height) => callback({ x, y, width, height }))
  }, [callback])

  return { ref, measure }
}

/**
 * Anchor for triggers hosted in the native iOS 26 header: `measureInWindow` reports their y relative to the area below the header,
 * so the position comes from the press event (page position minus the touch's offset inside the pressed view) and only the size
 * from the measurement. The pressed view must be the touch target itself (`pointerEvents="box-only"`) for the offset to be its own.
 */
export const measureAnchorFromPress = (
  view: View | null,
  event: GestureResponderEvent | undefined,
  callback: (anchor: ContextMenuAnchor) => void,
) => {
  const touch = event?.nativeEvent
  const origin =
    touch && [touch.pageX, touch.pageY, touch.locationX, touch.locationY].every(Number.isFinite)
      ? { x: touch.pageX - touch.locationX, y: touch.pageY - touch.locationY }
      : null

  view?.measureInWindow((x, y, width, height) => {
    callback({ x: origin?.x ?? x, y: origin?.y ?? y, width, height })
  })
}
