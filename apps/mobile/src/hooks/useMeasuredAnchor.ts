import { useCallback, useRef } from 'react'
import type { View } from 'react-native'
import type { ContextMenuAnchor } from '../components/ContextMenu'

/** Returns a ref for a `collapsable={false}` view and a function that reports its window rect to `callback`. */
export const useMeasuredAnchor = <T extends View = View>(callback: (anchor: ContextMenuAnchor) => void) => {
  const ref = useRef<T>(null)
  const measure = useCallback(() => {
    ref.current?.measureInWindow((x, y, width, height) => callback({ x, y, width, height }))
  }, [callback])

  return { ref, measure }
}
