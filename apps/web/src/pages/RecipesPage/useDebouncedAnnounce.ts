import { useEffect, useRef } from 'react'
import { announce } from '../../components/LiveAnnouncer/announcer'

const DEFAULT_DELAY_MS = 700
// Data refetches briefly blank the message; only a gap this long counts as "gone".
const FORGET_AFTER_MS = 3000

/**
 * Speaks `message` politely once it has stopped changing for `delayMs`, so typing or ticking
 * boxes quickly produces one announcement rather than one per change. The message the component
 * mounts with is not spoken (the page was just opened). `null` stays silent.
 *
 * Speech repeats only when `message` or `key` really changes (`key` is for context that is not
 * in the text, such as the search query). A `null` gap shorter than a few seconds, like a
 * background refetch, does not make the same message speak again.
 */
export const useDebouncedAnnounce = (
  message: string | null,
  delayMs = DEFAULT_DELAY_MS,
  key = ''
) => {
  const lastSpoken = useRef(message === null ? null : `${key}\u0000${message}`)

  useEffect(() => {
    if (message === null) {
      const forget = window.setTimeout(() => {
        lastSpoken.current = null
      }, FORGET_AFTER_MS)

      return () => window.clearTimeout(forget)
    }
    const signature = `${key}\u0000${message}`
    if (signature === lastSpoken.current) return
    const timer = window.setTimeout(() => {
      lastSpoken.current = signature
      announce(message)
    }, delayMs)

    return () => window.clearTimeout(timer)
  }, [message, key, delayMs])
}
