import { useState } from 'react'

// Stays true once `value` has been true. While `reset` is true it is false and the latch is cleared.
export const useLatchedTrue = (value: boolean, reset = false) => {
  const [latched, setLatched] = useState(value)

  if (reset) {
    if (latched) setLatched(false)

    return false
  }
  if (value && !latched) setLatched(true)

  return value || latched
}
