import { useCallback, useEffect, useRef, useState } from 'react'
import { RESEND_COOLDOWN_SECONDS } from './helpers'

export const useResendCooldown = () => {
  const [seconds, setSeconds] = useState(RESEND_COOLDOWN_SECONDS)
  const timer = useRef<ReturnType<typeof setInterval> | null>(null)

  const stop = useCallback(() => {
    if (timer.current) clearInterval(timer.current)
    timer.current = null
  }, [])

  const start = useCallback(() => {
    stop()
    setSeconds(RESEND_COOLDOWN_SECONDS)
    timer.current = setInterval(() => {
      setSeconds((current) => {
        if (current <= 1) stop()

        return Math.max(0, current - 1)
      })
    }, 1000)
  }, [stop])

  useEffect(() => {
    start()

    return stop
  }, [start, stop])

  return { seconds, start }
}
