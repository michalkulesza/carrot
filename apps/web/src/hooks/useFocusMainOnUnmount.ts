import { useEffect, useRef } from 'react'
import { focusMain } from '../utils/mainLandmark'

/**
 * For a route overlay (a recipe opened by direct link has no opener to return to): when the
 * component unmounts and focus fell to `<body>`, move it to `<main>`. If the dialog library
 * already returned focus to a real control, that is left alone.
 */
export const useFocusMainOnUnmount = () => {
  const mounted = useRef(false)

  useEffect(() => {
    mounted.current = true

    return () => {
      mounted.current = false
      // After the modal library has restored its own focus; skipped for StrictMode's remount.
      requestAnimationFrame(() => {
        if (mounted.current) return

        const active = document.activeElement
        if (!active || active === document.body || !active.isConnected)
          focusMain()
      })
    }
  }, [])
}
