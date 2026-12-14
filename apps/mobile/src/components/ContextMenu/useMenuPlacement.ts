import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { LayoutChangeEvent, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { MENU_WIDTH, MENU_WIDTH_WIDE } from './constants'
import { placeMenu } from './positioning'
import type { ContextMenuAnchor } from './types'

interface Heights {
  first: number
  current: number
}

interface OverlayRect {
  x: number
  y: number
  width: number
  height: number
}

/** Measures the overlay (window coords) and the menu's natural height, then places the menu. `resetKey` restarts measuring for a new opening. */
export const useMenuPlacement = (anchor: ContextMenuAnchor | undefined, wide: boolean, cornerAnchored: boolean, resetKey: unknown) => {
  const insets = useSafeAreaInsets()
  const overlayRef = useRef<View>(null)
  const [overlay, setOverlay] = useState<OverlayRect | null>(null)
  const [heights, setHeights] = useState<Heights | null>(null)

  useEffect(() => setHeights(null), [resetKey])

  const handleOverlayLayout = useCallback(() => {
    overlayRef.current?.measureInWindow((x, y, width, height) => setOverlay({ x, y, width, height }))
  }, [])

  const handleContentLayout = useCallback((event: LayoutChangeEvent) => {
    const { height } = event.nativeEvent.layout
    if (height <= 0) return

    setHeights((prev) => (prev ? (prev.current === height ? prev : { ...prev, current: height }) : { first: height, current: height }))
  }, [])

  const placement = useMemo(() => {
    if (!overlay || !heights) return null

    const result = placeMenu({
      anchor: anchor ? { ...anchor, x: anchor.x - overlay.x, y: anchor.y - overlay.y } : undefined,
      width: wide ? MENU_WIDTH_WIDE : MENU_WIDTH,
      cornerAnchored,
      firstHeight: heights.first,
      height: heights.current,
      viewport: overlay,
      insetTop: insets.top,
      insetBottom: insets.bottom,
    })
    // TEMPORARY: remove once header-anchored menus are confirmed aligned on device.
    if (__DEV__) console.log('[ContextMenu] anchor', JSON.stringify({ anchor, overlay, insets, menuHeight: heights.first, cornerAnchored, placement: result }))

    return result
  }, [overlay, heights, anchor, wide, cornerAnchored, insets.top, insets.bottom])

  return { overlayRef, handleOverlayLayout, handleContentLayout, placement, contentHeight: heights?.current ?? 0 }
}
