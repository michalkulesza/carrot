import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useGSAP } from '@gsap/react'
import { gsap } from 'gsap'
import type { Location } from 'react-router-dom'
import { focusMain } from '../../utils/mainLandmark'

gsap.registerPlugin(useGSAP)

// Lazy pages mount after the swap; give them a moment before looking for the heading.
const SETTLE_MS = 150
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)'

/** Moves focus to the page's h1 (or <main>), unless focus already sits somewhere meaningful. */
const focusPageHeading = (content: HTMLElement | null) => {
  const active = document.activeElement
  if (active?.closest('[role="dialog"], [role="alertdialog"]')) return

  const idle =
    !active ||
    active === document.body ||
    !active.isConnected ||
    active.tagName === 'MAIN'
  if (!idle) return

  const heading = content?.querySelector('h1')
  if (!heading) return focusMain()

  heading.tabIndex = -1
  heading.focus({ preventScroll: true })
}

interface PageTransitionProps {
  location: Location
  children: (displayLocation: Location) => ReactNode
  /**
   * Runs after the displayed page changed to a different pathname (never on first render), once
   * the outgoing page is gone. This is the moment to move focus: the wrapper that holds this
   * component (the `<main>`) stays mounted throughout, so landmarks never double up mid-fade.
   */
  onDisplayedPathnameChange?: (displayed: Location) => void
}

const PageTransition = ({
  location,
  children,
  onDisplayedPathnameChange,
}: PageTransitionProps) => {
  const contentRef = useRef<HTMLDivElement>(null)
  const previousPathnameRef = useRef(location.pathname)
  const timelineRef = useRef<gsap.core.Timeline>(undefined)
  // A fresh object per swap, so every swap commits and resumes the paused timeline below.
  const [transition, setTransition] = useState({ location })
  // Same page (only search/hash changed): show the new location immediately, no extra render.
  const displayLocation =
    transition.location.pathname === location.pathname
      ? location
      : transition.location
  const displayedPathnameRef = useRef(displayLocation.pathname)
  const onChangeRef = useRef(onDisplayedPathnameChange)
  const settleTimerRef = useRef<number>(undefined)
  const [announcement, setAnnouncement] = useState('')
  useEffect(() => {
    onChangeRef.current = onDisplayedPathnameChange
  })

  useEffect(() => {
    if (displayedPathnameRef.current === displayLocation.pathname) return

    displayedPathnameRef.current = displayLocation.pathname
    onChangeRef.current?.(displayLocation)

    window.clearTimeout(settleTimerRef.current)
    settleTimerRef.current = window.setTimeout(() => {
      focusPageHeading(contentRef.current)
      setAnnouncement(document.title)
    }, SETTLE_MS)
  }, [displayLocation])

  useEffect(() => () => window.clearTimeout(settleTimerRef.current), [])

  useGSAP(
    () => {
      const content = contentRef.current
      if (!content) return

      if (previousPathnameRef.current === location.pathname) return

      previousPathnameRef.current = location.pathname

      // Killed, not reverted: a revert would snap a half-faded page back to its starting opacity.
      timelineRef.current?.kill()

      if (window.matchMedia(REDUCED_MOTION_QUERY).matches) {
        gsap.set(content, { clearProps: 'transform,opacity,visibility' })
        setTransition({ location })

        return
      }

      timelineRef.current = gsap
        .timeline({
          // A lingering transform would become the containing block for `position: fixed`
          // descendants (docked bars).
          onComplete: () => {
            gsap.set(content, { clearProps: 'transform' })
          },
        })
        .to(content, { autoAlpha: 0, y: -8, duration: 0.12 })
        // React commits the new page some frames later; hold here so the old one never fades back in.
        .addPause('>', () => setTransition({ location }))
        .fromTo(
          content,
          { autoAlpha: 0, y: 12 },
          {
            autoAlpha: 1,
            y: 0,
            duration: 0.2,
            ease: 'power2.out',
            immediateRender: false,
          }
        )
    },
    { dependencies: [location.pathname], scope: contentRef }
  )

  // The new page is in the DOM: fade it in.
  useLayoutEffect(() => {
    timelineRef.current?.resume()
  }, [transition])

  return (
    <>
      <div ref={contentRef}>{children(displayLocation)}</div>
      <div role="status" aria-live="polite" className="sr-only">
        {announcement}
      </div>
    </>
  )
}

export default PageTransition
