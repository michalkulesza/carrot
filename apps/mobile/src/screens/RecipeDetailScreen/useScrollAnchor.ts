import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import type { LayoutChangeEvent, ScrollView, View } from 'react-native'
import { HERO_HEIGHT } from './styles'
import { useCancellableWaits } from './useCancellableWaits'
import { HEADER_HEIGHT } from './useScrollToStep'

const MEASURE_TIMEOUT_MS = 200
const TOP_ZONE = HERO_HEIGHT / 2
// Restore runs on the first content-size change after `apply`, else one frame later, but never later than this.
const LAYOUT_SAFETY_TIMEOUT_MS = 90
// Late layout (e.g. the new rows finishing) can still move the row: re-check a couple of times after the first restore.
const CORRECTION_DELAYS_MS = [60, 140]
const CORRECTION_TOLERANCE_PX = 1.5
// The content-height hold is released just after the last correction check.
const HOLD_RELEASE_DELAY_MS = CORRECTION_DELAYS_MS[CORRECTION_DELAYS_MS.length - 1] + 30

const devNow = () => (__DEV__ ? performance.now() : 0)

// Page sections in top-to-bottom order; used to find a fallback when an anchor row no longer exists.
const SECTION_ORDER = ['hero', 'title', 'taxonomy', 'stats', 'serves', 'ingredients', 'steps', 'source-notes', 'notes', 'related']

// Not yet in the ScrollView typings (RN 0.85 has it at runtime).
interface ScrollViewInner {
  getInnerViewRef: () => View | null
}

export type AnchorRef = (view: View | null) => void

// `viewportY` is the row's distance below the top of the scroll view; it does not depend on the scroll offset.
export type ScrollAnchor =
  | { kind: 'top'; offset: number; reason: string }
  | { kind: 'item'; key: string; screenY: number; viewportY: number; offset: number }
type ItemAnchor = Extract<ScrollAnchor, { kind: 'item' }>

interface Measured {
  y: number
  height: number
}

const isRowKey = (key: string) => key.startsWith('ing:') || key.startsWith('step:')

const sectionOf = (key: string) => {
  if (key.startsWith('ing:')) return 'ingredients'
  if (key.startsWith('step:')) return 'steps'

  return key
}

// Candidate keys to restore to: the item itself, its section, then each preceding section.
const fallbackKeys = (key: string) => {
  const section = sectionOf(key)
  const sectionIndex = SECTION_ORDER.indexOf(section)
  const preceding = sectionIndex > 0 ? SECTION_ORDER.slice(0, sectionIndex).reverse() : []

  return [...new Set([key, section, ...preceding])]
}

interface UseScrollAnchorArgs {
  scrollRef: RefObject<ScrollView | null>
  offsetRef: RefObject<number>
  topInset: number
  markProgrammaticScroll?: () => void
}

export const useScrollAnchor = ({ scrollRef, offsetRef, topInset, markProgrammaticScroll }: UseScrollAnchorArgs) => {
  const { waitFrame } = useCancellableWaits()
  const viewsRef = useRef(new Map<string, View>())
  const refCallbacksRef = useRef(new Map<string, AnchorRef>())
  const generationRef = useRef(0)
  const contentHeightRef = useRef(0)
  // Height of the page content itself (without the hold), reported by the content wrapper's onLayout.
  const naturalHeightRef = useRef(0)
  const [holdHeight, setHoldHeight] = useState<number | null>(null)
  const viewportHeightRef = useRef(0)
  const timersRef = useRef(new Set<ReturnType<typeof setTimeout>>())
  const layoutWaitRef = useRef<{ promise: Promise<void>; resolve: () => void } | null>(null)

  useEffect(() => {
    const timers = timersRef.current

    return () => {
      timers.forEach((timer) => clearTimeout(timer))
      timers.clear()
    }
  }, [])

  const register = useCallback((key: string): AnchorRef => {
    const existing = refCallbacksRef.current.get(key)
    if (existing) return existing

    const callback: AnchorRef = (view) => {
      if (view) viewsRef.current.set(key, view)
      else viewsRef.current.delete(key)
    }
    refCallbacksRef.current.set(key, callback)

    return callback
  }, [])

  const measure = useCallback(
    (view: View) =>
      new Promise<Measured | null>((resolve) => {
        const timer = setTimeout(() => {
          timersRef.current.delete(timer)
          resolve(null)
        }, MEASURE_TIMEOUT_MS)
        timersRef.current.add(timer)
        view.measureInWindow((_x, y, _width, height) => {
          clearTimeout(timer)
          timersRef.current.delete(timer)
          resolve({ y, height })
        })
      }),
    [],
  )

  // Window Y of the top edge of the scroll view (fixed while switching modes).
  const measureScrollTop = useCallback(
    () =>
      new Promise<number>((resolve) => {
        const scroll = scrollRef.current?.getNativeScrollRef()
        if (!scroll) {
          resolve(0)

          return
        }
        const timer = setTimeout(() => {
          timersRef.current.delete(timer)
          resolve(0)
        }, MEASURE_TIMEOUT_MS)
        timersRef.current.add(timer)
        scroll.measureInWindow((_x, y) => {
          clearTimeout(timer)
          timersRef.current.delete(timer)
          resolve(y)
        })
      }),
    [scrollRef],
  )

  // Y of a row within the scroll content. Unlike a window Y it does not depend on the (possibly stale) scroll offset.
  const measureContentY = useCallback(
    (view: View) =>
      new Promise<number | null>((resolve) => {
        const inner = (scrollRef.current as unknown as ScrollViewInner | null)?.getInnerViewRef()
        if (!inner) {
          resolve(null)

          return
        }
        const timer = setTimeout(() => {
          timersRef.current.delete(timer)
          resolve(null)
        }, MEASURE_TIMEOUT_MS)
        timersRef.current.add(timer)
        const done = (y: number | null) => {
          clearTimeout(timer)
          timersRef.current.delete(timer)
          resolve(y)
        }
        view.measureLayout(inner, (_x, y) => done(y), () => done(null))
      }),
    [scrollRef],
  )

  const capture = useCallback(async (): Promise<ScrollAnchor> => {
    const offset = offsetRef.current
    if (offset < TOP_ZONE) return { kind: 'top', offset, reason: 'offset-in-top-zone' }

    const viewportTop = topInset + HEADER_HEIGHT
    const entries = [...viewsRef.current.entries()]
    const measured = await Promise.all(
      entries.map(async ([key, view]) => {
        const result = await measure(view)

        return result ? { key, ...result } : null
      }),
    )
    const visible = measured.filter(
      (item): item is { key: string; y: number; height: number } =>
        item !== null && item.height > 0 && item.y + item.height > viewportTop,
    )
    const topmost = (items: typeof visible) => items.reduce<(typeof visible)[number] | null>(
      (best, item) => (best === null || item.y < best.y ? item : best),
      null,
    )
    const pick = topmost(visible.filter((item) => isRowKey(item.key))) ?? topmost(visible)

    if (!pick) return { kind: 'top', offset, reason: `no-visible-anchor(registered=${entries.length})` }

    const scrollTop = await measureScrollTop()

    return { kind: 'item', key: pick.key, screenY: pick.y, viewportY: pick.y - scrollTop, offset }
  }, [offsetRef, topInset, measure, measureScrollTop])

  const bumpGeneration = useCallback(() => {
    generationRef.current += 1

    return generationRef.current
  }, [])

  // Call right before applying the mode switch: restore() then resolves as soon as the new layout reports its size.
  const expectLayout = useCallback(() => {
    let resolve: () => void = () => {}
    const promise = new Promise<void>((done) => {
      resolve = done
    })
    layoutWaitRef.current = { promise, resolve }
  }, [])

  // Resolves on the first content-size change after `expectLayout`, else one frame later (or after the safety timeout).
  const waitForLayout = useCallback(async () => {
    const pending = layoutWaitRef.current
    if (!pending) {
      await waitFrame()

      return 'no-wait'
    }

    const timer = setTimeout(() => {
      timersRef.current.delete(timer)
      pending.resolve()
    }, LAYOUT_SAFETY_TIMEOUT_MS)
    timersRef.current.add(timer)
    const winner = await Promise.race([
      pending.promise.then(() => 'content-size' as const),
      waitFrame().then(() => 'frame' as const),
    ])
    clearTimeout(timer)
    timersRef.current.delete(timer)
    if (layoutWaitRef.current === pending) layoutWaitRef.current = null

    return winner
  }, [waitFrame])

  // Finds the anchor (or the nearest preceding section) in the new layout and returns where the scroll must go.
  const resolveTarget = useCallback(
    async (anchor: ItemAnchor, generation: number) => {
      for (const key of fallbackKeys(anchor.key)) {
        const view = viewsRef.current.get(key)
        if (!view) continue

        const contentY = await measureContentY(view)
        if (generation !== generationRef.current) return null
        if (contentY === null) continue

        const maxOffset = Math.max(0, contentHeightRef.current - viewportHeightRef.current)
        const target = Math.min(maxOffset, Math.max(0, contentY - anchor.viewportY))

        return { key, contentY, target, maxOffset }
      }

      return null
    },
    [measureContentY],
  )

  // Freezes the scroll content at its current height so the layout swap cannot shrink it and make iOS clamp the offset.
  const hold = useCallback(() => {
    const height = Math.ceil(contentHeightRef.current)
    if (height <= 0) return

    setHoldHeight(height)
    if (__DEV__) console.log('[mode-switch] hold', { height, natural: Math.round(naturalHeightRef.current) })
  }, [])

  // Lifts the hold once the restore is done. If the new natural height cannot reach the current offset plus the
  // viewport, keeps just enough height for that so releasing does not clamp the offset (next switch replaces it).
  const releaseHold = useCallback(
    (generation: number) => {
      if (generation !== generationRef.current) return

      const natural = naturalHeightRef.current
      const needed = Math.ceil(offsetRef.current + viewportHeightRef.current)
      const keep = natural > 0 && natural < needed ? needed : null
      setHoldHeight(keep)
      if (__DEV__) {
        console.log('[mode-switch] release', {
          natural: Math.round(natural),
          needed,
          offset: Math.round(offsetRef.current),
          kept: keep,
        })
      }
    },
    [offsetRef],
  )

  const scheduleRelease = useCallback(
    (generation: number) => {
      const timer = setTimeout(() => {
        timersRef.current.delete(timer)
        releaseHold(generation)
      }, HOLD_RELEASE_DELAY_MS)
      timersRef.current.add(timer)
    },
    [releaseHold],
  )

  const restore = useCallback(
    async (anchor: ScrollAnchor, generation: number) => {
      const startedAt = devNow()
      const trigger = await waitForLayout()
      if (generation !== generationRef.current) return

      if (anchor.kind === 'top') {
        markProgrammaticScroll?.()
        scrollRef.current?.scrollTo({ y: 0, animated: false })
        if (__DEV__) console.log('[mode-switch] restore', { anchor, trigger, result: 'top' })
        scheduleRelease(generation)

        return
      }

      const resolved = await resolveTarget(anchor, generation)
      if (generation !== generationRef.current) return
      if (!resolved) {
        if (__DEV__) console.log('[mode-switch] restore', { anchor, trigger, result: 'anchor-not-found, offset left as is' })
        scheduleRelease(generation)

        return
      }

      markProgrammaticScroll?.()
      scrollRef.current?.scrollTo({ y: resolved.target, animated: false })
      if (__DEV__) {
        console.log('[mode-switch] restore', {
          anchor,
          trigger,
          foundKey: resolved.key,
          contentY: Math.round(resolved.contentY),
          targetOffset: Math.round(resolved.target),
          maxOffset: Math.round(resolved.maxOffset),
          offsetBefore: Math.round(offsetRef.current),
          ms: Math.round(devNow() - startedAt),
        })
      }

      scheduleRelease(generation)

      // Late layout or a native reset can still move the row; re-check without holding up the caller.
      CORRECTION_DELAYS_MS.forEach((delay, attempt) => {
        const timer = setTimeout(() => {
          timersRef.current.delete(timer)
          if (generation !== generationRef.current) return

          void resolveTarget(anchor, generation).then((next) => {
            if (!next || generation !== generationRef.current) return

            const drift = next.target - offsetRef.current
            if (__DEV__) {
              console.log('[mode-switch] correction check', {
                attempt,
                offset: Math.round(offsetRef.current),
                target: Math.round(next.target),
              })
            }
            if (Math.abs(drift) > CORRECTION_TOLERANCE_PX) {
              markProgrammaticScroll?.()
              scrollRef.current?.scrollTo({ y: next.target, animated: false })
            }
          })
        }, delay)
        timersRef.current.add(timer)
      })
    },
    [waitForLayout, resolveTarget, scrollRef, offsetRef, markProgrammaticScroll, scheduleRelease],
  )

  const handleContentSizeChange = useCallback((_width: number, height: number) => {
    contentHeightRef.current = height
    layoutWaitRef.current?.resolve()
  }, [])

  const handleLayout = useCallback((event: LayoutChangeEvent) => {
    viewportHeightRef.current = event.nativeEvent.layout.height
  }, [])

  const handleNaturalLayout = useCallback((event: LayoutChangeEvent) => {
    naturalHeightRef.current = event.nativeEvent.layout.height
  }, [])

  return useMemo(
    () => ({
      register,
      capture,
      restore,
      expectLayout,
      bumpGeneration,
      handleContentSizeChange,
      handleLayout,
      handleNaturalLayout,
      hold,
      holdHeight,
    }),
    [
      register,
      capture,
      restore,
      expectLayout,
      bumpGeneration,
      handleContentSizeChange,
      handleLayout,
      handleNaturalLayout,
      hold,
      holdHeight,
    ],
  )
}

export type ScrollAnchorApi = ReturnType<typeof useScrollAnchor>
