import { useEffect, useRef } from 'react'
import type { StepRequest } from './cookStart'

const READY_TIMEOUT_MS = 1500
const VERIFY_DELAY_MS = 700
const HIGHLIGHT_MS = 1800
const SETTLED_TOLERANCE_PX = 8

const isScrollable = (el: HTMLElement) => {
  const overflowY = getComputedStyle(el).overflowY

  return (
    (overflowY === 'auto' || overflowY === 'scroll') &&
    el.scrollHeight > el.clientHeight
  )
}

const findScroller = (el: HTMLElement) => {
  let parent = el.parentElement
  while (parent) {
    if (isScrollable(parent)) return parent
    parent = parent.parentElement
  }

  return null
}

// True while an enter animation/transition is still running on el or an ancestor
// (smooth scrolling inside a moving/transforming dialog is dropped by browsers).
const isAnimating = (el: HTMLElement) =>
  typeof document.getAnimations === 'function' &&
  document.getAnimations().some((animation) => {
    if (animation.playState !== 'running') return false
    if (animation.effect?.getComputedTiming().iterations === Infinity)
      return false
    const target = (animation.effect as KeyframeEffect | null)?.target

    return target instanceof Element && target.contains(el)
  })

const targetTop = (el: HTMLElement, scroller: HTMLElement) => {
  const elRect = el.getBoundingClientRect()
  const scrollerRect = scroller.getBoundingClientRect()
  const centered =
    elRect.top -
    scrollerRect.top +
    scroller.scrollTop -
    (scroller.clientHeight - elRect.height) / 2

  return Math.max(0, centered)
}

// Scrolls the Recipe details step list to a requested step once the modal has
// rendered and finished animating in, re-checks that the scroll stuck, then
// consumes the request via onHandled. Keyed only on the request so re-renders or
// refetched recipe objects never cancel it midway.
export const useStepRequestScroll = (
  stepRequest: StepRequest | null | undefined,
  enabled: boolean,
  onHandled: (() => void) | undefined
) => {
  const onHandledRef = useRef(onHandled)
  useEffect(() => {
    onHandledRef.current = onHandled
  })

  useEffect(() => {
    if (!stepRequest || !enabled) return
    const id = `timer-step-${stepRequest.componentIndex}-${stepRequest.stepIndex}`
    const reduceMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches
    const startedAt = performance.now()
    let frame = 0
    let verifyTimer: ReturnType<typeof setTimeout> | undefined
    let cancelled = false

    const finish = () => {
      if (!cancelled) onHandledRef.current?.()
    }

    const scrollToStep = (el: HTMLElement, behavior: ScrollBehavior) => {
      const scroller = findScroller(el)
      if (scroller)
        scroller.scrollTo({ top: targetTop(el, scroller), behavior })
      else el.scrollIntoView({ behavior, block: 'center' })
    }

    const run = (el: HTMLElement) => {
      scrollToStep(el, reduceMotion ? 'auto' : 'smooth')
      el.classList.add('recipe-step-highlight')
      setTimeout(
        () => el.classList.remove('recipe-step-highlight'),
        HIGHLIGHT_MS
      )
      // Layout shifts (images) or a swallowed smooth scroll: snap to the step.
      verifyTimer = setTimeout(
        () => {
          const current = document.getElementById(id)
          const scroller = current && findScroller(current)
          if (
            current &&
            scroller &&
            Math.abs(scroller.scrollTop - targetTop(current, scroller)) >
              SETTLED_TOLERANCE_PX
          )
            scrollToStep(current, 'auto')
          finish()
        },
        reduceMotion ? 0 : VERIFY_DELAY_MS
      )
    }

    const poll = () => {
      if (cancelled) return
      const el = document.getElementById(id)
      const timedOut = performance.now() - startedAt > READY_TIMEOUT_MS
      const ready = el && el.getBoundingClientRect().height > 0
      if (el && ready && (!isAnimating(el) || timedOut)) return run(el)
      if (timedOut) return finish()
      frame = requestAnimationFrame(poll)
    }
    frame = requestAnimationFrame(poll)

    return () => {
      cancelled = true
      cancelAnimationFrame(frame)
      clearTimeout(verifyTimer)
    }
  }, [stepRequest, enabled])
}
