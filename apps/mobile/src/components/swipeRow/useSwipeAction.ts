import { useCallback, useEffect, useMemo, useRef } from 'react'
import type { LayoutChangeEvent } from 'react-native'
import { Gesture } from 'react-native-gesture-handler'
import type { SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable'
import { Easing, runOnJS, useReducedMotion, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated'
import { selectionHaptic } from '../ui/haptics'
import { useSwipeRowCoordinator } from './SwipeRowCoordinator'

export const SWIPE_ACTION_WIDTH = 72
const SWIPE_OFF_MS = 180
const SWIPE_OFF_EASING = Easing.in(Easing.quad)

// An open row arms the action once the drag passes the larger of half the row or the action plus this extra travel.
const ARM_ROW_FRACTION = 0.5
const ARM_EXTRA_DISTANCE = 80
const SWIPE_ACTIVE_OFFSET = 10

const armDistance = (rowWidth: number, actionWidth: number) => {
  'worklet'
  return Math.max(rowWidth * ARM_ROW_FRACTION, actionWidth + ARM_EXTRA_DISTANCE)
}

interface UseSwipeActionParams {
  id: string
  enabled: boolean
  collapsing: boolean
  onAction: (id: string) => void
  // Lets a long swipe from the closed state arm the action, not just a second swipe on an open row.
  armFromClosed?: boolean
  actionWidth?: number
  // Fires once when the action is revealed from closed (not for a full swipe, which stays armed).
  onReveal?: () => void
}

export const useSwipeAction = ({
  id,
  enabled,
  collapsing,
  onAction,
  armFromClosed = false,
  actionWidth = SWIPE_ACTION_WIDTH,
  onReveal,
}: UseSwipeActionParams) => {
  const reduceMotion = useReducedMotion()
  const coordinator = useSwipeRowCoordinator()
  const swipeableRef = useRef<SwipeableMethods>(null)
  const translationRef = useRef<SharedValue<number> | null>(null)
  const swipeActiveRef = useRef(false)
  const openRef = useRef(false)
  const actionRequestedRef = useRef(false)
  const rowWidthRef = useRef(0)
  const previousCollapsingRef = useRef(collapsing)
  const rowWidth = useSharedValue(0)
  const open = useSharedValue(false)
  const startedOpen = useSharedValue(false)
  const armed = useSharedValue(false)
  const committed = useSharedValue(false)

  useEffect(() => coordinator.register(id, {
    close: () => {
      if (openRef.current && !actionRequestedRef.current) swipeableRef.current?.close()
    },
  }), [coordinator, id])

  // A failed action brings the row back (collapsing -> expanding); undo the swipe state so it is visible and retryable.
  useEffect(() => {
    const previous = previousCollapsingRef.current
    previousCollapsingRef.current = collapsing
    if (!previous || collapsing) return

    swipeableRef.current?.reset()
    swipeActiveRef.current = false
    openRef.current = false
    actionRequestedRef.current = false
    open.value = false
    armed.value = false
    committed.value = false
  }, [collapsing, open, armed, committed])

  const requestAction = useCallback(() => {
    if (actionRequestedRef.current) return

    actionRequestedRef.current = true
    onAction(id)
  }, [id, onAction])

  const handleFullSwipe = useCallback(() => {
    if (actionRequestedRef.current) return

    const translation = translationRef.current
    if (reduceMotion || !translation) {
      requestAction()
      return
    }

    actionRequestedRef.current = true
    translation.value = withTiming(-rowWidthRef.current, { duration: SWIPE_OFF_MS, easing: SWIPE_OFF_EASING }, () => {
      runOnJS(onAction)(id)
    })
  }, [reduceMotion, requestAction, onAction, id])

  // Runs beside the swipeable's own pan: the swipeable decides open/close, this one decides whether the release is armed.
  const fullSwipeGesture = useMemo(() => Gesture.Pan()
    .enabled(enabled)
    .activeOffsetX([-SWIPE_ACTIVE_OFFSET, SWIPE_ACTIVE_OFFSET])
    .onStart(() => {
      startedOpen.value = open.value
      committed.value = false
    })
    .onUpdate((event) => {
      if (!startedOpen.value && !armFromClosed) return

      const startOffset = startedOpen.value ? -actionWidth : 0
      const nextArmed = startOffset + event.translationX < -armDistance(rowWidth.value, actionWidth)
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
    }), [enabled, armFromClosed, actionWidth, startedOpen, open, committed, armed, rowWidth, handleFullSwipe])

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

  const handleCloseStartDrag = useCallback(() => {
    swipeActiveRef.current = true
    coordinator.notifyClosing(id)
  }, [coordinator, id])

  const handleWillOpen = useCallback(() => {
    const wasOpen = openRef.current
    openRef.current = true
    open.value = true
    coordinator.notifyOpened(id)
    if (!wasOpen && !armed.value) onReveal?.()
  }, [coordinator, id, open, armed, onReveal])

  const handleWillClose = useCallback(() => {
    openRef.current = false
    open.value = false
    coordinator.notifyClosing(id)
  }, [coordinator, id, open])

  const handleClose = useCallback(() => { swipeActiveRef.current = false }, [])

  return {
    swipeableRef,
    swipeActiveRef,
    armed,
    fullSwipeGesture,
    requestAction,
    handleRowLayout,
    handleBindTranslation,
    handleOpenStartDrag,
    handleCloseStartDrag,
    handleWillOpen,
    handleWillClose,
    handleClose,
  }
}
