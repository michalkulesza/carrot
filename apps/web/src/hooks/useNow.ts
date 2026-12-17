import { useEffect, useState } from 'react'

/**
 * Current time in ms, refreshed every second while `active`. Lets a component that shows a
 * countdown re-render on its own instead of every subscriber re-rendering on a global tick.
 */
export const useNow = (active: boolean): number => {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (!active) return
    setNow(Date.now())
    const id = setInterval(() => setNow(Date.now()), 1000)

    return () => clearInterval(id)
  }, [active])

  return now
}
