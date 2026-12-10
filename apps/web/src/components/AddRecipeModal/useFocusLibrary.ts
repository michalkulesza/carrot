import { useEffect, useRef } from 'react'

const GIVE_UP_MS = 1500

interface UseFocusLibraryOptions {
  isOpen: boolean
  /** True when the open request asked for the library to be focused. */
  enabled: boolean
}

/**
 * One-shot: scrolls the library section into view and focuses it once it has
 * rendered (whatever state it is in), waiting up to 1.5s for it to mount.
 * Re-arms whenever the modal closes or `enabled` toggles.
 */
export const useFocusLibrary = ({
  isOpen,
  enabled,
}: UseFocusLibraryOptions) => {
  const sectionRef = useRef<HTMLDivElement>(null)
  const doneRef = useRef(false)
  const expiredRef = useRef(false)
  const active = isOpen && enabled

  useEffect(() => {
    doneRef.current = false
    expiredRef.current = false
    if (!active) return
    const timer = window.setTimeout(() => {
      expiredRef.current = true
    }, GIVE_UP_MS)

    return () => window.clearTimeout(timer)
  }, [active])

  useEffect(() => {
    if (!active || doneRef.current || expiredRef.current) return
    const frame = requestAnimationFrame(() => {
      const section = sectionRef.current
      if (!section || doneRef.current || expiredRef.current) return
      doneRef.current = true
      const reduceMotion = window.matchMedia(
        '(prefers-reduced-motion: reduce)'
      ).matches
      section.scrollIntoView({
        block: 'start',
        behavior: reduceMotion ? 'auto' : 'smooth',
      })
      section.focus({ preventScroll: true })
    })

    return () => cancelAnimationFrame(frame)
  }, [active])

  return sectionRef
}
