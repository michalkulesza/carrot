import { useCallback, useEffect, useRef, useState } from 'react'

export interface OverflowFade {
  start: boolean
  end: boolean
}

/** Which edges of a horizontally scrollable element have more content hidden beyond them. */
export const useOverflowFade = <T extends HTMLElement>() => {
  const ref = useRef<T>(null)
  const [fade, setFade] = useState<OverflowFade>({ start: false, end: false })

  const update = useCallback(() => {
    const el = ref.current
    if (!el) return
    const start = el.scrollLeft > 1
    const end = el.scrollLeft + el.clientWidth < el.scrollWidth - 1
    setFade((prev) =>
      prev.start === start && prev.end === end ? prev : { start, end }
    )
  }, [])

  useEffect(() => {
    const el = ref.current
    if (!el) return
    update()
    const observer = new ResizeObserver(update)
    observer.observe(el)
    Array.from(el.children).forEach((child) => observer.observe(child))

    return () => observer.disconnect()
  }, [update])

  return { ref, fade, onScroll: update }
}
