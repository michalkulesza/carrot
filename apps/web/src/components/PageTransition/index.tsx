import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useGSAP } from '@gsap/react'
import { gsap } from 'gsap'
import type { Location } from 'react-router-dom'
import { focusMain } from '../../utils/mainLandmark'

gsap.registerPlugin(useGSAP)

// Lazy pages mount after the swap; give them a moment before looking for the heading.
const SETTLE_MS = 150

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
  const [transitionLocation, setDisplayLocation] = useState(location)
  // Same page (only search/hash changed): show the new location immediately, no extra render.
  const displayLocation =
    transitionLocation.pathname === location.pathname
      ? location
      : transitionLocation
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

      const media = gsap.matchMedia()
      media.add('(prefers-reduced-motion: reduce)', () => {
        setDisplayLocation(location)
      })
      media.add('(prefers-reduced-motion: no-preference)', () => {
        const timeline = gsap
          .timeline({ defaults: { overwrite: 'auto' } })
          .to(content, { autoAlpha: 0, y: -8, duration: 0.12 })
          .add(() => setDisplayLocation(location))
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

        // A lingering transform would become the containing block for `position: fixed`
        // descendants (docked bars), so it is cleared on finish and when interrupted.
        timeline.eventCallback('onComplete', () => {
          gsap.set(content, { clearProps: 'transform' })
        })

        return () => {
          timeline.kill()
          gsap.set(content, { clearProps: 'transform' })
        }
      })

      return () => media.revert()
    },
    {
      dependencies: [location.pathname],
      scope: contentRef,
      revertOnUpdate: true,
    }
  )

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
