import { useCallback, useEffect, useMemo, useRef, type RefObject } from 'react'
import type { BottomSheetModal } from '@gorhom/bottom-sheet'
import { useSharedValue, type SharedValue } from 'react-native-reanimated'

const MAX_OPEN_ATTEMPTS = 60
const OPEN_INDEX = 0
const CLOSED_INDEX = -1
const VISIBLE_THRESHOLD = -0.5
const OPEN_CHECK_MS = 700

export interface PresentableSheet {
  ref: RefObject<BottomSheetModal | null>
  present: () => void
  close: () => void
  hide: () => void
  prewarm: () => void
  release: () => void
  sheetProps: {
    index: number
    animatedIndex: SharedValue<number>
    animateOnMount: boolean
    enableDismissOnClose: boolean
    onAnimate: (fromIndex: number, toIndex: number) => void
    onChange: (index: number) => void
    onDismiss: () => void
  }
}

// The sheet mounts hidden (index -1) and stays mounted, so opening is only a slide: no content mount or measuring.
// gorhom ignores snapToIndex until it has measured its layout, so the open is retried each frame until it starts.
// gorhom can cancel an open without any callback (content resizing mid-slide), so the real animatedIndex decides
// whether a tap opens, and a check after each open re-snaps a sheet that never arrived.
export const usePresentableSheet = (onClosed?: () => void, onOpened?: () => void): PresentableSheet => {
  const ref = useRef<BottomSheetModal>(null)
  const mountedRef = useRef(false)
  const openingRef = useRef(false)
  const indexRef = useRef(CLOSED_INDEX)
  const frameRef = useRef<number | null>(null)
  const checkTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const animatedIndex = useSharedValue(CLOSED_INDEX)
  const resnappedRef = useRef(false)

  const cancelOpen = useCallback(() => {
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current)
    if (checkTimerRef.current) clearTimeout(checkTimerRef.current)
    frameRef.current = null
    checkTimerRef.current = null
    openingRef.current = false
  }, [])

  const requestOpen = useCallback((attempt: number) => {
    ref.current?.snapToIndex(OPEN_INDEX)
    if (attempt >= MAX_OPEN_ATTEMPTS) {
      openingRef.current = false
      return
    }

    frameRef.current = requestAnimationFrame(() => {
      if (openingRef.current) requestOpen(attempt + 1)
    })
  }, [])

  const mount = useCallback(() => {
    if (mountedRef.current) return

    mountedRef.current = true
    ref.current?.present()
  }, [])

  const present = useCallback(() => {
    const isVisible = animatedIndex.value > VISIBLE_THRESHOLD
    if (openingRef.current || (isVisible && indexRef.current !== CLOSED_INDEX)) return

    cancelOpen()
    indexRef.current = CLOSED_INDEX
    resnappedRef.current = false
    openingRef.current = true
    mount()
    requestOpen(1)
  }, [animatedIndex, cancelOpen, mount, requestOpen])

  const close = useCallback(() => ref.current?.close(), [])

  // Stops a pending or running open (retries and the arrival check included), so it can't pop up over another sheet.
  const hide = useCallback(() => {
    const isActive = openingRef.current || indexRef.current !== CLOSED_INDEX || animatedIndex.value > CLOSED_INDEX
    cancelOpen()
    if (!isActive) return

    ref.current?.close()
  }, [animatedIndex, cancelOpen])

  const release = useCallback(() => {
    if (!mountedRef.current || openingRef.current || indexRef.current !== CLOSED_INDEX) return

    mountedRef.current = false
    ref.current?.dismiss()
  }, [])

  const checkArrived = useCallback(() => {
    checkTimerRef.current = null
    if (resnappedRef.current || indexRef.current === CLOSED_INDEX || animatedIndex.value > VISIBLE_THRESHOLD) return

    resnappedRef.current = true
    ref.current?.snapToIndex(OPEN_INDEX)
  }, [animatedIndex])

  const settleIndex = useCallback(
    (index: number) => {
      if (index !== CLOSED_INDEX) {
        indexRef.current = index
        cancelOpen()
        checkTimerRef.current = setTimeout(checkArrived, OPEN_CHECK_MS)
        return
      }

      // A hidden mount can report -1 while an open is still being retried; only a sheet that was open closes.
      if (indexRef.current === CLOSED_INDEX) return

      indexRef.current = CLOSED_INDEX
      cancelOpen()
      onClosed?.()
    },
    [cancelOpen, checkArrived, onClosed],
  )

  const handleAnimate = useCallback((_fromIndex: number, toIndex: number) => settleIndex(toIndex), [settleIndex])

  const handleChange = useCallback(
    (index: number) => {
      settleIndex(index)
      if (index !== CLOSED_INDEX) onOpened?.()
    },
    [settleIndex, onOpened],
  )

  const handleDismiss = useCallback(() => {
    mountedRef.current = false
    cancelOpen()
    if (indexRef.current === CLOSED_INDEX) return

    indexRef.current = CLOSED_INDEX
    onClosed?.()
  }, [cancelOpen, onClosed])

  useEffect(() => cancelOpen, [cancelOpen])

  const sheetProps = useMemo(
    () => ({
      index: CLOSED_INDEX,
      animatedIndex,
      animateOnMount: false,
      enableDismissOnClose: false,
      onAnimate: handleAnimate,
      onChange: handleChange,
      onDismiss: handleDismiss,
    }),
    [animatedIndex, handleAnimate, handleChange, handleDismiss],
  )

  return useMemo(
    () => ({ ref, present, close, hide, prewarm: mount, release, sheetProps }),
    [present, close, hide, mount, release, sheetProps],
  )
}
