import { useCallback, useMemo, useRef, useState } from 'react'
import type { NativeScrollEvent, NativeSyntheticEvent, ScrollView } from 'react-native'
import type { DraxMonitorEventData, DraxViewProps } from 'react-native-drax'
import { useDragAutoScroll } from '../../hooks/useDragAutoScroll'
import { mediumHaptic, selectionHaptic, successHaptic } from '../../components/ui/haptics'

export const LONG_PRESS_MS = 300
export const HOLD_SLOP = 10
const DUPLICATE_DROP_MS = 600

export interface DragPayload {
  entryId: string
  fromIso: string
}

export const useMealPlanDrag = ({
  scrollRef,
  coveredTop,
  coveredBottom,
  onMove,
}: {
  scrollRef: React.RefObject<ScrollView | null>
  coveredTop: number
  coveredBottom: number
  onMove: (entryId: string, toIso: string) => void
}) => {
  const [scrollLocked, setScrollLocked] = useState(false)
  const scrollYRef = useRef(0)
  const viewportHeightRef = useRef(0)
  const lastDropRef = useRef<{ key: string; at: number } | null>(null)

  const autoScroll = useDragAutoScroll({ scrollRef, scrollYRef, topClearance: coveredTop, bottomClearance: coveredBottom })
  const { update: updateAutoScroll, stop: stopAutoScroll, handleViewportLayout, handleContentSizeChange } = autoScroll

  const handleDragStart = useCallback(() => {
    mediumHaptic()
    setScrollLocked(true)
  }, [])

  const handleDragEnd = useCallback(() => {
    stopAutoScroll()
    setScrollLocked(false)
  }, [stopAutoScroll])

  const handleScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    scrollYRef.current = event.nativeEvent.contentOffset.y
  }, [])

  const handleScrollViewportLayout = useCallback(
    (height: number) => {
      viewportHeightRef.current = height
      handleViewportLayout(height)
    },
    [handleViewportLayout],
  )

  const handleMonitorOver = useCallback(
    (event: DraxMonitorEventData) => updateAutoScroll(event.dragAbsolutePosition.y),
    [updateAutoScroll],
  )
  const handleMonitorEnd = useCallback(() => {
    stopAutoScroll()
    return undefined
  }, [stopAutoScroll])

  const monitorProps = useMemo<Partial<DraxViewProps>>(
    () => ({ monitoring: true, onMonitorDragOver: handleMonitorOver, onMonitorDragEnd: handleMonitorEnd, onMonitorDragDrop: handleMonitorEnd }),
    [handleMonitorOver, handleMonitorEnd],
  )

  // Returns whether the drop was accepted (the preview then disappears instead of snapping back to the old day).
  const handleDrop = useCallback(
    (entryId: string, toIso: string, pointerY: number) => {
      const covered = pointerY < coveredTop || pointerY > viewportHeightRef.current - coveredBottom
      if (covered) return false

      const key = `${entryId}:${toIso}`
      const now = Date.now()
      const last = lastDropRef.current
      if (last && last.key === key && now - last.at < DUPLICATE_DROP_MS) return true

      lastDropRef.current = { key, at: now }
      successHaptic()
      onMove(entryId, toIso)
      return true
    },
    [coveredTop, coveredBottom, onMove],
  )

  return {
    scrollLocked,
    monitorProps,
    handleDragStart,
    handleDragEnd,
    handleScroll,
    handleScrollViewportLayout,
    handleContentSizeChange,
    handleDrop,
    handleDragEnter: selectionHaptic,
  }
}

export type MealPlanDrag = ReturnType<typeof useMealPlanDrag>
