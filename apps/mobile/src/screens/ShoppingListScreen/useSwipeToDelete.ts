import { useCallback, useEffect, useMemo, useRef } from 'react'
import type { LayoutChangeEvent } from 'react-native'
import { Gesture } from 'react-native-gesture-handler'
import type { SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable'
import { runOnJS, useReducedMotion, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated'
import { selectionHaptic } from '../../components/ui/haptics'
import type { RowPhase } from './helpers'
import { COLLAPSE_EASING, SWIPE_OFF_MS } from './motion'
import { DELETE_ACTION_WIDTH } from './styles'
import { useSwipeRowCoordinator } from './SwipeRowCoordinator'

// An open row arms the delete once the drag passes the larger of half the row or the action plus this extra travel.
const ARM_ROW_FRACTION = 0.5
const ARM_EXTRA_DISTANCE = 80
const SWIPE_ACTIVE_OFFSET = 10

const armDistance = (rowWidth: number) => {
  'worklet'
  return Math.max(rowWidth * ARM_ROW_FRACTION, DELETE_ACTION_WIDTH + ARM_EXTRA_DISTANCE)
}

const isCollapsingPhase = (phase: RowPhase) => phase === 'collapsing' || phase === 'removing'

interface UseSwipeToDeleteParams {
  id: string
  enabled: boolean
  phase: RowPhase
  onDelete: (id: string) => void
}

export const useSwipeToDelete = ({ id, enabled, phase, onDelete }: UseSwipeToDeleteParams) => {
  const reduceMotion = useReducedMotion()
  const coordinator = useSwipeRowCoordinator()
  const swipeableRef = useRef<SwipeableMethods>(null)
  const translationRef = useRef<SharedValue<number> | null>(null)
  const swipeActiveRef = useRef(false)
  const openRef = useRef(false)
  const deleteRequestedRef = useRef(false)
  const rowWidthRef = useRef(0)
  const previousPhaseRef = useRef(phase)
  const rowWidth = useSharedValue(0)
  const open = useSharedValue(false)
  const startedOpen = useSharedValue(false)
  const armed = useSharedValue(false)
  const committed = useSharedValue(false)

  useEffect(() => coordinator.register(id, {
    close: () => {
      if (openRef.current) swipeableRef.current?.close()
    },
  }), [coordinator, id])

  // A failed delete brings the row back (collapsing -> expanding); undo the swipe state so it is visible and retryable.
  useEffect(() => {
    const previous = previousPhaseRef.current
    previousPhaseRef.current = phase
    if (!isCollapsingPhase(previous) || isCollapsingPhase(phase)) return

    swipeableRef.current?.reset()
    swipeActiveRef.current = false
    openRef.current = false
    deleteRequestedRef.current = false
    open.value = false
    armed.value = false
    committed.value = false
  }, [phase, open, armed, committed])

  const requestDelete = useCallback(() => {
    if (deleteRequestedRef.current) return

    deleteRequestedRef.current = true
    onDelete(id)
  }, [id, onDelete])

  const handleFullSwipe = useCallback(() => {
    if (deleteRequestedRef.current) return

    const translation = translationRef.current
    if (reduceMotion || !translation) {
      requestDelete()
      return
    }

    deleteRequestedRef.current = true
    translation.value = withTiming(-rowWidthRef.current, { duration: SWIPE_OFF_MS, easing: COLLAPSE_EASING }, () => {
      runOnJS(onDelete)(id)
    })
  }, [reduceMotion, requestDelete, onDelete, id])

  // Runs beside the swipeable's own pan: the swipeable decides open/close, this one decides whether the release is armed.
  const fullSwipeGesture = useMemo(() => Gesture.Pan()
    .enabled(enabled)
    .activeOffsetX([-SWIPE_ACTIVE_OFFSET, SWIPE_ACTIVE_OFFSET])
    .onStart(() => {
      startedOpen.value = open.value
      committed.value = false
    })
    .onUpdate((event) => {
      if (!startedOpen.value) return

      const nextArmed = -DELETE_ACTION_WIDTH + event.translationX < -armDistance(rowWidth.value)
      if (nextArmed === armed.value) return

      armed.value = nextArmed
      runOnJS(selectionHaptic)()
    })
    .onEnd((_event, success) => {
      if (!success || !armed.value) return

      committed.value = true
      runOnJS(handleFullSwipe)()
    })
    .onFinalize(() => {
      if (!committed.value) armed.value = false
    }), [enabled, startedOpen, open, committed, armed, rowWidth, handleFullSwipe])

  const handleRowLayout = useCallback((event: LayoutChangeEvent) => {
    rowWidthRef.current = event.nativeEvent.layout.width
    rowWidth.value = event.nativeEvent.layout.width
  }, [rowWidth])

  const handleBindTranslation = useCallback((translation: SharedValue<number>) => {
    translationRef.current = translation
  }, [])

  const handleOpenStartDrag = useCallback(() => {
    swipeActiveRef.current = true
    coordinator.notifyOpening(id)
  }, [coordinator, id])

  const handleCloseStartDrag = useCallback(() => { swipeActiveRef.current = true }, [])

  const handleWillOpen = useCallback(() => {
    openRef.current = true
    open.value = true
  }, [open])

  const handleWillClose = useCallback(() => {
    openRef.current = false
    open.value = false
  }, [open])

  const handleClose = useCallback(() => { swipeActiveRef.current = false }, [])

  return {
    swipeableRef,
    swipeActiveRef,
    armed,
    fullSwipeGesture,
    requestDelete,
    handleRowLayout,
    handleBindTranslation,
    handleOpenStartDrag,
    handleCloseStartDrag,
    handleWillOpen,
    handleWillClose,
    handleClose,
  }
}
