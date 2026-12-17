import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useGSAP } from '@gsap/react'
import { gsap } from 'gsap'
import type { Location } from 'react-router-dom'

gsap.registerPlugin(useGSAP)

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
  useEffect(() => {
    onChangeRef.current = onDisplayedPathnameChange
  })

  useEffect(() => {
    if (displayedPathnameRef.current === displayLocation.pathname) return

    displayedPathnameRef.current = displayLocation.pathname
    onChangeRef.current?.(displayLocation)
  }, [displayLocation])

  useGSAP(
    () => {
      const content = contentRef.current
      if (!content) return

      if (previousPathnameRef.current === location.pathname) return

      previousPathnameRef.current = location.pathname

      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        setDisplayLocation(location)

        return
      }

      gsap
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
            // A lingering transform would become the containing block for
            // `position: fixed` descendants (docked bars), detaching them from the viewport.
            clearProps: 'transform',
            immediateRender: false,
          }
        )
    },
    {
      dependencies: [location.pathname],
      scope: contentRef,
      revertOnUpdate: true,
    }
  )

  return <div ref={contentRef}>{children(displayLocation)}</div>
}

export default PageTransition
