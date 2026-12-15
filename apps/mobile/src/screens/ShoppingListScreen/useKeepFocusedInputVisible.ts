import { useCallback, useEffect, useMemo, useRef, type RefObject } from 'react'
import { Keyboard, type KeyboardEvent, type ScrollView } from 'react-native'
import type { FocusedInputRef, FocusedInputTracker } from './FocusedInputContext'

export const KEYBOARD_MARGIN = 20
// Row insert / layout animations move the field after content size changes; re-check once they settle.
export const LAYOUT_SETTLE_MS = 300

interface UseKeepFocusedInputVisibleParams {
  scrollRef: RefObject<ScrollView | null>
  // Current scroll offset, kept up to date by the screen's onScroll handler.
  scrollYRef: RefObject<number>
  reduceMotion: boolean
}

// Keeps the focused field's visible box (add field border, editor underline wrap) at least KEYBOARD_MARGIN above the keyboard.
export const useKeepFocusedInputVisible = ({ scrollRef, scrollYRef, reduceMotion }: UseKeepFocusedInputVisibleParams) => {
  const focusedRef = useRef<FocusedInputRef | null>(null)
  const keyboardTopRef = useRef<number | null>(null)
  const settleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const reduceMotionRef = useRef(reduceMotion)
  reduceMotionRef.current = reduceMotion

  const ensureVisible = useCallback(() => {
    const keyboardTop = keyboardTopRef.current
    const field = focusedRef.current?.current
    if (keyboardTop === null || !field) return

    field.measureInWindow((_x, y, _width, height) => {
      const overlap = y + height + KEYBOARD_MARGIN - keyboardTop
      if (overlap <= 0) return

      scrollRef.current?.scrollTo({ y: scrollYRef.current + overlap, animated: !reduceMotionRef.current })
    })
  }, [scrollRef, scrollYRef])

  const clearSettleTimer = useCallback(() => {
    if (settleTimerRef.current) clearTimeout(settleTimerRef.current)
    settleTimerRef.current = null
  }, [])

  const ensureVisibleSoonAndSettled = useCallback(() => {
    if (!focusedRef.current) return

    ensureVisible()
    clearSettleTimer()
    settleTimerRef.current = setTimeout(ensureVisible, LAYOUT_SETTLE_MS)
  }, [ensureVisible, clearSettleTimer])

  useEffect(() => {
    const handleShow = (event: KeyboardEvent) => {
      keyboardTopRef.current = event.endCoordinates.screenY
      ensureVisible()
    }
    const handleHide = () => {
      keyboardTopRef.current = null
    }
    const subscriptions = [
      Keyboard.addListener('keyboardWillShow', handleShow),
      Keyboard.addListener('keyboardDidShow', handleShow),
      Keyboard.addListener('keyboardWillChangeFrame', handleShow),
      Keyboard.addListener('keyboardWillHide', handleHide),
      Keyboard.addListener('keyboardDidHide', handleHide),
    ]
    return () => {
      subscriptions.forEach((subscription) => subscription.remove())
      clearSettleTimer()
    }
  }, [ensureVisible, clearSettleTimer])

  const tracker = useMemo<FocusedInputTracker>(() => ({
    onFocus: (input) => {
      focusedRef.current = input
      ensureVisibleSoonAndSettled()
    },
    onLayout: (input) => {
      if (focusedRef.current === input) ensureVisibleSoonAndSettled()
    },
    onBlur: (input) => {
      if (focusedRef.current !== input) return

      focusedRef.current = null
      clearSettleTimer()
    },
  }), [ensureVisibleSoonAndSettled, clearSettleTimer])

  return { tracker, handleContentSizeChange: ensureVisibleSoonAndSettled }
}
