import { useCallback, useMemo, useRef, useState } from 'react'
import { Keyboard } from 'react-native'
import { useCancellableWaits } from './useCancellableWaits'
import type { ScrollAnchorApi } from './useScrollAnchor'

const KEYBOARD_HIDE_TIMEOUT_MS = 400

// Runs a read <-> edit switch: dismiss keyboard, capture the scroll anchor, apply, re-anchor as soon as the new layout is in.
export const useModeTransition = (anchor: ScrollAnchorApi) => {
  const { waitFrame } = useCancellableWaits()
  const runningRef = useRef(false)
  const [transitioning, setTransitioning] = useState(false)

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
        if (__DEV__) console.log('[mode-switch] captured', snapshot)

        anchor.expectLayout()
        // Same tick as apply(): React commits the frozen height together with the new layout.
        anchor.hold()
        apply()
        await anchor.restore(snapshot, generation)
        mark('applyToRestore')
        if (__DEV__) console.log('[mode-switch]', { ...timings, total: Math.round(performance.now() - startedAt) })
      } finally {
        runningRef.current = false
        setTransitioning(false)
      }
    },
    [anchor, settleKeyboard],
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

  return useMemo(() => ({ switchMode, transitioning }), [switchMode, transitioning])
}
