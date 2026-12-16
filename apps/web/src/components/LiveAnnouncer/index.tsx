import { useEffect, useState } from 'react'
import { subscribeToAnnouncements } from './announcer'

// A region only speaks when its content changes, so empty it first, then fill it.
const REFILL_DELAY_MS = 60
// Stale text would be re-read when someone browses past the region.
const CLEAR_AFTER_MS = 8000

/**
 * The one always-mounted polite live region (`role="status"`, visually hidden). Mount it once,
 * high in the tree (App.tsx), outside anything that unmounts per route.
 *
 * `data-live-announcer="true"` is the marker React Aria looks for: while a HeroUI modal makes
 * the rest of the page inert/aria-hidden it leaves this node alone, and our own `inertOutside`
 * does the same, so announcements are still heard with a dialog open.
 */
const LiveAnnouncer = () => {
  const [text, setText] = useState('')

  useEffect(() => {
    let refill: number | undefined
    let clear: number | undefined
    let flip = false

    const unsubscribe = subscribeToAnnouncements((message) => {
      window.clearTimeout(refill)
      window.clearTimeout(clear)
      setText('')
      refill = window.setTimeout(() => {
        // Alternate a trailing no-break space so identical text still counts as a change.
        flip = !flip
        setText(flip ? message : `${message}\u00A0`)
        clear = window.setTimeout(() => setText(''), CLEAR_AFTER_MS)
      }, REFILL_DELAY_MS)
    })

    return () => {
      unsubscribe()
      window.clearTimeout(refill)
      window.clearTimeout(clear)
    }
  }, [])

  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      data-live-announcer="true"
      className="sr-only"
    >
      {text}
    </div>
  )
}

export default LiveAnnouncer
