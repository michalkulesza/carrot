import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import type BottomSheet from '@gorhom/bottom-sheet'
import { runOnJS, useAnimatedReaction, useSharedValue, type SharedValue } from 'react-native-reanimated'
import { sheetSwitchTiming } from '../../theme'

const OPEN_INDEX = 0
const CLOSED_INDEX = -1
const MOVING_THRESHOLD = CLOSED_INDEX + 0.001
const ARRIVED_THRESHOLD = -0.01
const FULLY_CLOSED_THRESHOLD = -0.99
const OPEN_GIVE_UP_MS = 1500
const OPEN_CHECK_MS = 700
const OPEN_RECHECK_MS = 700

// At or below this the sheet is at its hidden resting position: not visible, and full close has been detected.
const isClosedPosition = (index: number) => {
  'worklet'
  return index <= FULLY_CLOSED_THRESHOLD
}

export interface HideOptions {
  fast?: boolean
}

export interface PresentableSheet {
  ref: RefObject<BottomSheet | null>
  mounted: boolean
  targetIndex: SharedValue<number>
  present: () => void
  close: () => void
  hide: (options?: HideOptions) => void
  prewarm: () => void
  release: () => void
  sheetProps: {
    index: number
    animatedIndex: SharedValue<number>
    animateOnMount: boolean
    onAnimate: (fromIndex: number, toIndex: number) => void
  }
}

// Persistent sheets stay mounted (hidden) so opening is only a slide: no content mount or measuring. They are plain
// BottomSheets, not BottomSheetModals: gorhom's modal queue lets any 'switch' modal minimize a closed persistent sheet
// into a state that ignores snapToIndex forever. gorhom also ignores snapToIndex until its layout is measured, so an
// open is retried each frame until the sheet starts moving. `targetOpenRef` is what the user last asked for.
export const usePresentableSheet = (onClosed?: () => void, onOpened?: () => void): PresentableSheet => {
  const ref = useRef<BottomSheet>(null)
  const [mounted, setMounted] = useState(false)
  const mountedRef = useRef(false)
  const targetOpenRef = useRef(false)
  const arrivedRef = useRef(false)
  const pendingReleaseRef = useRef(false)
  const frameRef = useRef<number | null>(null)
  const checkTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const animatedIndex = useSharedValue(CLOSED_INDEX)
  const targetIndex = useSharedValue(CLOSED_INDEX)
  const onClosedRef = useRef(onClosed)
  const onOpenedRef = useRef(onOpened)
  onClosedRef.current = onClosed
  onOpenedRef.current = onOpened

  const setMountedState = useCallback((value: boolean) => {
    mountedRef.current = value
    setMounted(value)
  }, [])

  const setTarget = useCallback(
    (open: boolean) => {
      targetOpenRef.current = open
      targetIndex.value = open ? OPEN_INDEX : CLOSED_INDEX
    },
    [targetIndex],
  )

  const cancelPending = useCallback(() => {
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current)
    if (checkTimerRef.current) clearTimeout(checkTimerRef.current)
    frameRef.current = null
    checkTimerRef.current = null
  }, [])

  const handleArrived = useCallback(() => {
    if (!targetOpenRef.current || arrivedRef.current) return

    arrivedRef.current = true
    if (checkTimerRef.current) clearTimeout(checkTimerRef.current)
    checkTimerRef.current = null
    onOpenedRef.current?.()
  }, [])

  // The open failed for good: reset the target so the next present() starts fresh.
  const giveUpOpen = useCallback(() => {
    setTarget(false)
    onClosedRef.current?.()
  }, [setTarget])

  const startArrivalCheck = useCallback(() => {
    if (checkTimerRef.current) clearTimeout(checkTimerRef.current)
    checkTimerRef.current = setTimeout(() => {
      checkTimerRef.current = null
      if (!targetOpenRef.current || arrivedRef.current) return
      if (animatedIndex.value >= ARRIVED_THRESHOLD) {
        handleArrived()
        return
      }

      ref.current?.snapToIndex(OPEN_INDEX)
      // Final check: if the re-snap was ignored and the sheet sits closed, stop waiting. A sheet still on its way is
      // settled by the arrival reaction, or by handleFullyClosed if it ends up closed after all.
      checkTimerRef.current = setTimeout(() => {
        checkTimerRef.current = null
        if (!targetOpenRef.current || arrivedRef.current) return

        if (animatedIndex.value >= ARRIVED_THRESHOLD) handleArrived()
        else if (isClosedPosition(animatedIndex.value)) giveUpOpen()
      }, OPEN_RECHECK_MS)
    }, OPEN_CHECK_MS)
  }, [animatedIndex, handleArrived, giveUpOpen])

  const runOpenLoop = useCallback(
    (startedAt: number) => {
      frameRef.current = requestAnimationFrame(() => {
        frameRef.current = null
        if (!targetOpenRef.current) return

        if (animatedIndex.value > MOVING_THRESHOLD) {
          // Reopened right as it began closing: the index never crosses the arrival threshold, so settle it here.
          if (animatedIndex.value >= ARRIVED_THRESHOLD) handleArrived()
          else startArrivalCheck()
          return
        }

        if (Date.now() - startedAt > OPEN_GIVE_UP_MS) {
          giveUpOpen()
          return
        }

        ref.current?.snapToIndex(OPEN_INDEX)
        runOpenLoop(startedAt)
      })
    },
    [animatedIndex, giveUpOpen, startArrivalCheck, handleArrived],
  )

  const present = useCallback(() => {
    if (targetOpenRef.current) return

    pendingReleaseRef.current = false
    cancelPending()
    setTarget(true)
    arrivedRef.current = false
    if (!mountedRef.current) setMountedState(true)
    ref.current?.snapToIndex(OPEN_INDEX)
    runOpenLoop(Date.now())
  }, [cancelPending, setTarget, setMountedState, runOpenLoop])

  const hide = useCallback(
    (options?: HideOptions) => {
      cancelPending()
      const wasOpen = targetOpenRef.current
      setTarget(false)
      if (wasOpen || !isClosedPosition(animatedIndex.value)) {
        ref.current?.close(options?.fast ? sheetSwitchTiming : undefined)
      }
      if (wasOpen) onClosedRef.current?.()
    },
    [animatedIndex, cancelPending, setTarget],
  )

  const close = useCallback(() => hide(), [hide])

  const prewarm = useCallback(() => {
    if (!mountedRef.current) setMountedState(true)
  }, [setMountedState])

  const release = useCallback(() => {
    if (targetOpenRef.current || !isClosedPosition(animatedIndex.value)) {
      pendingReleaseRef.current = true
      hide({ fast: true })
      return
    }

    if (mountedRef.current) setMountedState(false)
  }, [animatedIndex, hide, setMountedState])

  const handleAnimate = useCallback(
    (_fromIndex: number, toIndex: number) => {
      if (toIndex !== CLOSED_INDEX || !targetOpenRef.current) return

      setTarget(false)
      cancelPending()
      onClosedRef.current?.()
    },
    [cancelPending, setTarget],
  )

  const handleFullyClosed = useCallback(() => {
    if (targetOpenRef.current) {
      // present() landed while the sheet was sliding out and gorhom ignored the snap: retry now that it is closed.
      if (!arrivedRef.current) {
        cancelPending()
        runOpenLoop(Date.now())
      }
      return
    }
    if (!pendingReleaseRef.current) return

    pendingReleaseRef.current = false
    setMountedState(false)
  }, [cancelPending, runOpenLoop, setMountedState])

  useAnimatedReaction(
    () => animatedIndex.value,
    (current, previous) => {
      if (previous === null) return

      if (current >= ARRIVED_THRESHOLD && previous < ARRIVED_THRESHOLD) runOnJS(handleArrived)()
      else if (isClosedPosition(current) && !isClosedPosition(previous)) runOnJS(handleFullyClosed)()
    },
  )

  useEffect(() => cancelPending, [cancelPending])

  const sheetProps = useMemo(
    () => ({ index: CLOSED_INDEX, animatedIndex, animateOnMount: false, onAnimate: handleAnimate }),
    [animatedIndex, handleAnimate],
  )

  return useMemo(
    () => ({ ref, mounted, targetIndex, present, close, hide, prewarm, release, sheetProps }),
    [mounted, targetIndex, present, close, hide, prewarm, release, sheetProps],
  )
}
