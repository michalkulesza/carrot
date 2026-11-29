import { useCallback, useRef, useState } from 'react'
import type { LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent, ScrollView } from 'react-native'

interface Frame {
  y: number
  height: number
}

const OFFSET_TOLERANCE = 1

const getCenteredOffset = (today: Frame, viewportHeight: number, contentHeight: number) => {
  const maxOffset = Math.max(0, contentHeight - viewportHeight)
  const offset = today.y + today.height / 2 - viewportHeight / 2

  return Math.min(maxOffset, Math.max(0, offset))
}

// The scroll can be reset after centring when the sheet attaches its list, so until the user drags, any scroll that
// lands away from today is put back. Needs the sheet's content panning off, or gorhom keeps snapping it to 0.
export const useCenterOnToday = (onCentered: () => void) => {
  const scrollRef = useRef<ScrollView>(null)
  const viewportHeightRef = useRef<number | null>(null)
  const contentHeightRef = useRef<number | null>(null)
  const todayFrameRef = useRef<Frame | null>(null)
  const userScrolledRef = useRef(false)
  const targetOffsetRef = useRef<number | null>(null)
  const [isHoldingToday, setIsHoldingToday] = useState(true)

  const center = useCallback(() => {
    const viewportHeight = viewportHeightRef.current
    const contentHeight = contentHeightRef.current
    const todayFrame = todayFrameRef.current
    if (userScrolledRef.current || viewportHeight === null || contentHeight === null || !todayFrame) return

    const offset = getCenteredOffset(todayFrame, viewportHeight, contentHeight)
    targetOffsetRef.current = offset

    scrollRef.current?.scrollTo({ y: offset, animated: false })
    onCentered()
  }, [onCentered])

  const handleScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const target = targetOffsetRef.current
    const drifted = target !== null && Math.abs(event.nativeEvent.contentOffset.y - target) > OFFSET_TOLERANCE
    if (userScrolledRef.current || !drifted) return

    scrollRef.current?.scrollTo({ y: target, animated: false })
  }, [])

  const handleViewportLayout = useCallback(
    (event: LayoutChangeEvent) => {
      viewportHeightRef.current = event.nativeEvent.layout.height
      center()
    },
    [center],
  )

  const handleContentSizeChange = useCallback(
    (_width: number, height: number) => {
      contentHeightRef.current = height
      center()
    },
    [center],
  )

  const handleTodayLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const { y, height } = event.nativeEvent.layout
      todayFrameRef.current = { y, height }
      center()
    },
    [center],
  )

  const handleScrollBeginDrag = useCallback(() => {
    userScrolledRef.current = true
    setIsHoldingToday(false)
  }, [])

  return {
    scrollRef,
    handleViewportLayout,
    handleContentSizeChange,
    handleTodayLayout,
    handleScroll: isHoldingToday ? handleScroll : undefined,
    handleScrollBeginDrag,
  }
}
