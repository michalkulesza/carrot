import { useCallback, useRef, useState, useSyncExternalStore } from 'react'

/**
 * Current time in ms, refreshed every second while `active`. Lets a component that shows a
 * countdown re-render on its own instead of every subscriber re-rendering on a global tick.
 */
export const useNow = (active: boolean): number => {
  const [initialNow] = useState(() => Date.now())
  // Read by the external-store snapshot; only written from subscribe/tick callbacks.
  const nowRef = useRef(initialNow)

  const subscribe = useCallback(
    (onChange: () => void) => {
      if (!active) return () => {}

      const tick = () => {
        nowRef.current = Date.now()
        onChange()
      }
      tick()
      const id = setInterval(tick, 1000)

      return () => clearInterval(id)
    },
    [active]
  )

  return useSyncExternalStore(subscribe, () => nowRef.current)
}
