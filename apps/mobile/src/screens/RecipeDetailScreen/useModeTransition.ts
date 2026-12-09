import { useCallback, useMemo, useRef, useState } from 'react'
import { Keyboard } from 'react-native'
import { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated'
import { useCancellableWaits } from './useCancellableWaits'
import type { ScrollAnchorApi } from './useScrollAnchor'

const FADE_OUT_MS = 70
const FADE_IN_MS = 120
// Dip only part way so the dark background never shows through for long.
const DIP_OPACITY = 0.4
const KEYBOARD_HIDE_TIMEOUT_MS = 400

// Runs a read <-> edit switch: dismiss keyboard, capture the scroll anchor, dip opacity, apply, re-anchor, fade back in.
export const useModeTransition = (anchor: ScrollAnchorApi) => {
  const reduceMotion = useReducedMotion()
  const { waitFrame, wait } = useCancellableWaits()
  const opacity = useSharedValue(1)
  const runningRef = useRef(false)
  const [transitioning, setTransitioning] = useState(false)

  const contentStyle = useAnimatedStyle(() => ({ opacity: opacity.value }))

  const settleKeyboard = useCallback(async () => {
    const wasVisible = Keyboard.isVisible()
    Keyboard.dismiss()
    if (wasVisible) {
      await new Promise<void>((resolve) => {
        const subscription = Keyboard.addListener('keyboardDidHide', () => {
          subscription.remove()
          resolve()
        })
        setTimeout(() => {
          subscription.remove()
          resolve()
        }, KEYBOARD_HIDE_TIMEOUT_MS)
      })
    }
    await waitFrame()
  }, [waitFrame])

  const run = useCallback(
    async (apply: () => void) => {
      const timings: Record<string, number> = {}
      const startedAt = __DEV__ ? performance.now() : 0
      let phaseStart = startedAt
      const mark = (phase: string) => {
        if (!__DEV__) return
        const now = performance.now()
        timings[phase] = Math.round(now - phaseStart)
        phaseStart = now
      }

      try {
        await settleKeyboard()
        mark('keyboardSettle')
        const generation = anchor.bumpGeneration()
        const snapshot = await anchor.capture()
        mark('capture')

        if (!reduceMotion) {
          opacity.value = withTiming(DIP_OPACITY, { duration: FADE_OUT_MS })
          await wait(FADE_OUT_MS)
        }
        mark('fadeOut')

        anchor.expectLayout()
        apply()
        await anchor.restore(snapshot, generation)
        mark('applyToRestore')

        if (!reduceMotion) {
          opacity.value = withTiming(1, { duration: FADE_IN_MS })
          await wait(FADE_IN_MS)
        }
        mark('fadeIn')
        if (__DEV__) console.log('[mode-switch]', { ...timings, total: Math.round(performance.now() - startedAt) })
      } finally {
        opacity.value = 1
        runningRef.current = false
        setTransitioning(false)
      }
    },
    [anchor, opacity, reduceMotion, settleKeyboard, wait],
  )

  // Returns false (and does nothing) while another switch is running.
  const switchMode = useCallback(
    (apply: () => void) => {
      if (runningRef.current) return false

      runningRef.current = true
      setTransitioning(true)
      void run(apply)

      return true
    },
    [run],
  )

  return useMemo(() => ({ switchMode, transitioning, contentStyle }), [switchMode, transitioning, contentStyle])
}
