import { useCallback, useSyncExternalStore } from 'react'

// Smaller differences are browser toolbars collapsing, not an on-screen keyboard.
const MIN_KEYBOARD_PX = 120

const getSnapshot = () => {
  const viewport = window.visualViewport
  if (!viewport) return 0

  const inset = Math.round(
    window.innerHeight - viewport.height - viewport.offsetTop
  )

  return inset >= MIN_KEYBOARD_PX ? inset : 0
}

const getServerSnapshot = () => 0

/**
 * Height in px the on-screen keyboard covers at the bottom of the layout viewport (0 when closed).
 * iOS Safari doesn't resize the layout viewport for the keyboard, so fixed bottom bars need this
 * offset to stay visible; browsers that honour `interactive-widget=resizes-content` report 0.
 */
export const useKeyboardInset = (): number => {
  const subscribe = useCallback((onChange: () => void) => {
    const viewport = window.visualViewport
    if (!viewport) return () => undefined

    viewport.addEventListener('resize', onChange)
    viewport.addEventListener('scroll', onChange)

    return () => {
      viewport.removeEventListener('resize', onChange)
      viewport.removeEventListener('scroll', onChange)
    }
  }, [])

  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}
