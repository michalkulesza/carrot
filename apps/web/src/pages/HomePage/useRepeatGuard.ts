import { useCallback, useRef } from 'react'

const REPEAT_GUARD_MS = 1000

/** Returns true when the action ran less than a second ago, so rapid repeat clicks are ignored. */
export const useRepeatGuard = () => {
  const lastAt = useRef(0)

  return useCallback(() => {
    const now = Date.now()
    if (now - lastAt.current < REPEAT_GUARD_MS) return true

    lastAt.current = now

    return false
  }, [])
}
