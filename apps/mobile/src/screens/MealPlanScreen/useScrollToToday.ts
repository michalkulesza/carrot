import { useCallback, useEffect, useRef } from 'react'
import type { LayoutChangeEvent } from 'react-native'
import type { RefObject } from 'react'
import type { ScrollView } from 'react-native'

interface DayLayout {
  top: number
  height: number
}

// Keeps today centred between the header and tab bar until the user scrolls, so late layout changes (entries loading) don't push it off-centre.
export const useScrollToToday = ({
  scrollRef,
  ready,
  todayIso,
  coveredTop,
  coveredBottom,
  onViewportLayout,
  onContentSizeChange,
}: {
  scrollRef: RefObject<ScrollView | null>
  ready: boolean
  todayIso: string
  coveredTop: number
  coveredBottom: number
  onViewportLayout: (height: number) => void
  onContentSizeChange: (width: number, height: number) => void
}) => {
  const daysTopRef = useRef<number | null>(null)
  const dayLayoutsRef = useRef(new Map<string, DayLayout>())
  const viewportHeightRef = useRef(0)
  const contentHeightRef = useRef(0)
  const pinnedRef = useRef(true)

  const flush = useCallback(
    (animated = false) => {
      const today = dayLayoutsRef.current.get(todayIso)
      const viewportHeight = viewportHeightRef.current
      const contentHeight = contentHeightRef.current
      if (!pinnedRef.current || !ready || daysTopRef.current === null || !today || !viewportHeight || !contentHeight) return

      const visibleCentre = coveredTop + (viewportHeight - coveredTop - coveredBottom) / 2
      const centred = daysTopRef.current + today.top + today.height / 2 - visibleCentre
      const maxY = Math.max(0, contentHeight - viewportHeight)
      const y = Math.min(Math.max(0, centred), maxY)

      scrollRef.current?.scrollTo({ y, animated })
    },
    [ready, todayIso, coveredTop, coveredBottom, scrollRef],
  )

  const handleDaysLayout = useCallback(
    (e: LayoutChangeEvent) => {
      daysTopRef.current = e.nativeEvent.layout.y
      flush()
    },
    [flush],
  )

  const handleDayLayout = useCallback(
    (iso: string, top: number, height: number) => {
      dayLayoutsRef.current.set(iso, { top, height })
      if (iso === todayIso) flush()
    },
    [todayIso, flush],
  )

  const handleScrollLayout = useCallback(
    (e: LayoutChangeEvent) => {
      viewportHeightRef.current = e.nativeEvent.layout.height
      onViewportLayout(e.nativeEvent.layout.height)
      flush()
    },
    [onViewportLayout, flush],
  )

  const handleContentSizeChange = useCallback(
    (width: number, height: number) => {
      onContentSizeChange(width, height)
      contentHeightRef.current = height
      flush()
    },
    [onContentSizeChange, flush],
  )

  const scrollToToday = useCallback(
    (animated = false) => {
      pinnedRef.current = true
      flush(animated)
    },
    [flush],
  )

  const releasePin = useCallback(() => {
    pinnedRef.current = false
  }, [])

  useEffect(() => {
    const frame = requestAnimationFrame(() => flush())

    return () => cancelAnimationFrame(frame)
  }, [flush])

  return { handleDaysLayout, handleDayLayout, handleScrollLayout, handleContentSizeChange, scrollToToday, releasePin }
}
