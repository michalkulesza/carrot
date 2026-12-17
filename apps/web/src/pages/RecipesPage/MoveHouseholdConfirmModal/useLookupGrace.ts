import { useEffect, useState } from 'react'

/** After this long, a planned-days lookup that is still loading no longer blocks Confirm. */
export const LOOKUP_GRACE_MS = 3000

/** True once `pending` has lasted `LOOKUP_GRACE_MS` while `active`; resets when either ends. */
export const useLookupGrace = (active: boolean, pending: boolean): boolean => {
  const [elapsed, setElapsed] = useState(false)
  const waiting = active && pending

  if (!waiting && elapsed) setElapsed(false)

  useEffect(() => {
    if (!waiting) return

    const timer = setTimeout(() => setElapsed(true), LOOKUP_GRACE_MS)

    return () => clearTimeout(timer)
  }, [waiting])

  return elapsed
}
