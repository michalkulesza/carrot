import { useCallback, useEffect, useRef, type ReactNode } from 'react'
import { Dimensions, View } from 'react-native'
import { useAnimatedReaction } from 'react-native-reanimated'
import { runOnJS } from 'react-native-worklets'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useDraxContext } from 'react-native-drax'
import { dragDebug } from './dragDebug'
import { styles } from './styles'

// Drax measures its root once on layout; if the screen sat mid-transition or under a moving header then, every hover is
// placed with a stale offset (off-screen, so the dragged row looks empty). Re-measure on each touch, well before the long press fires.
const DragRootSync = ({ children }: { children: ReactNode }) => {
  const { rootOffsetSV, hoverPositionSV, draggedIdSV, dragPhaseSV, hoverReadySV, getViewEntry } = useDraxContext()
  const rootRef = useRef<View>(null)
  const insets = useSafeAreaInsets()
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const handleTouchStart = useCallback(() => {
    rootRef.current?.measure((_x, _y, _width, _height, pageX, pageY) => {
      const current = rootOffsetSV.value
      if (current.x !== pageX || current.y !== pageY) rootOffsetSV.value = { x: pageX, y: pageY }
    })
  }, [rootOffsetSV])

  const snapshot = useCallback((event: string, draggedId: string) => {
    const entry = draggedId ? getViewEntry(draggedId) : undefined
    rootRef.current?.measureInWindow((x, y, width, height) => {
      dragDebug(event, {
        draggedId,
        phase: dragPhaseSV.value,
        hoverReady: hoverReadySV.value,
        rootOffset: rootOffsetSV.value,
        hoverPosition: hoverPositionSV.value,
        rootWindowFrame: { x, y, width, height },
        sourceFrame: entry?.measurements ?? null,
        screen: Dimensions.get('window'),
        insets,
      })
    })
  }, [dragPhaseSV, getViewEntry, hoverPositionSV, hoverReadySV, insets, rootOffsetSV])

  const handleDraggedChange = useCallback((draggedId: string) => {
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = null
    if (!draggedId) {
      dragDebug('dragEnd', {})
      return
    }
    snapshot('dragStart', draggedId)
    timerRef.current = setTimeout(() => snapshot('drag+300ms', draggedId), 300)
  }, [snapshot])

  useAnimatedReaction(
    () => draggedIdSV.value,
    (id, previous) => {
      if (id !== previous) runOnJS(handleDraggedChange)(id)
    },
  )

  useEffect(() => () => { if (timerRef.current) clearTimeout(timerRef.current) }, [])

  return (
    <View ref={rootRef} style={styles.flex} collapsable={false} onTouchStart={handleTouchStart}>
      {children}
    </View>
  )
}

export default DragRootSync
