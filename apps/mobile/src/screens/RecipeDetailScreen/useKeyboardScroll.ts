import { useCallback, useEffect, useMemo, useRef } from 'react'
import { Keyboard, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollView, type View } from 'react-native'
import type { ScrollIntoViewActions } from './ScrollIntoViewContext'
import { createScrollJumpMonitor } from './scrollDiagnostics'

const KEYBOARD_BREATHING_ROOM = 24

export const KEYBOARD_SCROLL_EVENT_THROTTLE = 32

export const useKeyboardScroll = () => {
  const scrollRef = useRef<ScrollView>(null)
  const targetRef = useRef<View | null>(null)
  const offsetRef = useRef(0)
  const monitor = useMemo(createScrollJumpMonitor, [])

  const scrollTargetAboveKeyboard = useCallback(() => {
    const target = targetRef.current
    const keyboard = Keyboard.metrics()
    if (!target || !keyboard) return

    target.measureInWindow((_x, y, _width, height) => {
      if (targetRef.current !== target) return

      const overflow = y + height + KEYBOARD_BREATHING_ROOM - keyboard.screenY
      if (overflow > 0) {
        monitor.markProgrammaticScroll()
        scrollRef.current?.scrollTo({ y: offsetRef.current + overflow, animated: true })
      }
    })
  }, [monitor])

  useEffect(() => {
    const subscription = Keyboard.addListener('keyboardDidShow', scrollTargetAboveKeyboard)

    return () => subscription.remove()
  }, [scrollTargetAboveKeyboard])

  const handleScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    offsetRef.current = event.nativeEvent.contentOffset.y
    if (__DEV__) monitor.onScroll(event.nativeEvent.contentOffset.y)
  }, [monitor])

  // Drag/momentum tracking so dev diagnostics can tell user scrolling from an unexplained jump.
  const dragHandlers = useMemo(
    () => ({
      onScrollBeginDrag: monitor.onBeginDrag,
      onScrollEndDrag: monitor.onEndDrag,
      onMomentumScrollBegin: monitor.onMomentumBegin,
      onMomentumScrollEnd: monitor.onMomentumEnd,
    }),
    [monitor],
  )

  const handleTouchStart = useCallback(() => {
    if (targetRef.current) Keyboard.dismiss()
  }, [])

  const scrollIntoView = useCallback(
    (target: View | null) => {
      targetRef.current = target
      scrollTargetAboveKeyboard()
    },
    [scrollTargetAboveKeyboard],
  )

  const release = useCallback(() => {
    targetRef.current = null
  }, [])

  const actions = useMemo<ScrollIntoViewActions>(() => ({ scrollIntoView, release }), [scrollIntoView, release])

  return {
    scrollRef,
    offsetRef,
    handleScroll,
    handleTouchStart,
    actions,
    dragHandlers,
    markProgrammaticScroll: monitor.markProgrammaticScroll,
  }
}
