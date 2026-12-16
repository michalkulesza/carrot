import { useEffect, useRef, type RefObject } from 'react'

const isShown = (element: HTMLElement) => element.getClientRects().length > 0

/**
 * A step swaps its form for a loading state and back: the focused control unmounts, so focus
 * falls to <body>. When loading ends, move it to the element marked `data-refocus` (the URL
 * field, the text area, the photo chooser) unless the user already put it somewhere else.
 */
export const useRefocusAfterLoading = (
  containerRef: RefObject<HTMLElement | null>,
  loading: boolean
) => {
  const wasLoading = useRef(false)

  useEffect(() => {
    if (loading) {
      wasLoading.current = true

      return
    }
    if (!wasLoading.current) return
    wasLoading.current = false

    const container = containerRef.current
    const active = document.activeElement
    if (
      !container ||
      (active && active !== document.body && container.contains(active))
    )
      return

    const target = Array.from(
      container.querySelectorAll<HTMLElement>('[data-refocus]')
    ).find(isShown)
    target?.focus({ preventScroll: true })
  }, [containerRef, loading])
}
