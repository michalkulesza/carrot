import { useLayoutEffect, useRef, type RefObject } from 'react'
import { focusLayers, tabWrapTarget } from '../utils/focusLayers'
import { inertOutside } from '../utils/inertOutside'
import { focusMain } from '../utils/mainLandmark'

interface DialogFocusOptions {
  isOpen: boolean
  /** Called on Escape, only for the topmost layer and only if nothing else handled the key. */
  onClose?: () => void
  /** Trap Tab and make the page behind inert. Default true; pass false for popovers. */
  modal?: boolean
  /** Move focus into the layer when it opens. Default true; pass false when focus must stay (a combobox input). */
  autoFocus?: boolean
}

const FOCUSABLE =
  'a[href], area[href], button, input:not([type="hidden"]), select, textarea, summary, [contenteditable="true"], [tabindex]'

const isTabbable = (element: HTMLElement) =>
  !element.matches(':disabled') &&
  element.tabIndex >= 0 &&
  !element.closest('[inert], [hidden]') &&
  element.getClientRects().length > 0 &&
  getComputedStyle(element).visibility !== 'hidden'

const getTabbables = (container: HTMLElement) =>
  Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    isTabbable
  )

// Safari does not focus a button on click, so activeElement stays on <body>. Remember the last
// pointer target so focus can still return to the control that opened the layer.
let lastPointerTarget: Element | null = null
// A child can pull focus into the layer before this hook runs (an autofocused input), so the
// element that lost focus a moment ago is remembered too.
const RECENT_BLUR_MS = 1000
let lastBlurred: { element: Element; at: number } | null = null
const trackPointer = () => {
  document.addEventListener(
    'focusout',
    (event) => {
      if (event.target instanceof Element)
        lastBlurred = { element: event.target, at: performance.now() }
    },
    true
  )
  document.addEventListener(
    'pointerdown',
    (event) => {
      lastPointerTarget = event.target instanceof Element ? event.target : null
    },
    true
  )
  // A key press means the opener (if any) is the focused element, not the last click.
  document.addEventListener(
    'keydown',
    () => {
      lastPointerTarget = null
    },
    true
  )
}
// At module load, so the click that opens the very first layer is already recorded. The guard
// lets node tests import this file.
if (typeof document !== 'undefined') trackPointer()

const findOpener = (container: HTMLElement): HTMLElement | null => {
  const active = document.activeElement
  if (
    active instanceof HTMLElement &&
    active !== document.body &&
    !container.contains(active)
  )
    return active

  const clicked = lastPointerTarget?.closest<HTMLElement>(FOCUSABLE) ?? null
  if (clicked && !container.contains(clicked)) return clicked

  const blurred = lastBlurred
  if (
    blurred &&
    performance.now() - blurred.at < RECENT_BLUR_MS &&
    blurred.element instanceof HTMLElement &&
    blurred.element !== document.body &&
    blurred.element.isConnected &&
    !container.contains(blurred.element)
  )
    return blurred.element

  return null
}

const focusIn = (container: HTMLElement) => {
  if (container.contains(document.activeElement)) return

  const preferred = container.querySelector<HTMLElement>('[data-autofocus]')
  const target =
    (preferred && isTabbable(preferred) ? preferred : null) ??
    getTabbables(container)[0] ??
    container
  target.focus({ preventScroll: true })
}

/**
 * Focus management for a custom overlay (sheet, dialog, popover). Do not use it on a HeroUI
 * `Modal`/`Drawer`: those already do all of this.
 *
 * While `isOpen` and `ref.current` is mounted, it:
 * - registers the element as the topmost layer (a shared stack, so layers nest in any order);
 * - moves focus in (unless `autoFocus` is false): the `[data-autofocus]` element, else the first tabbable, else the container
 *   (given `tabindex="-1"` if it has none);
 * - modal layers: wraps Tab and Shift+Tab inside the element and makes the rest of the page
 *   `inert` (the live announcer and toasts stay available);
 * - closes on Escape, only when this is the top layer and the key was not already handled
 *   (`defaultPrevented`). It stops the event so a HeroUI modal beneath does not also close;
 * - on close, returns focus to the opener, or to `<main id="main">` if the opener is gone.
 *   Focus is left alone if the user already moved it somewhere else.
 *
 * Cleanup always lifts the inert state, so the page is never left inert, including under React
 * StrictMode's mount/unmount/mount, an unmounting trigger, or an exiting framer-motion layer.
 *
 * Inside `AnimatePresence`, pass `isOpen: isPresent` (from `useIsPresent()`) so the layer closes
 * when its exit animation starts rather than when the element finally unmounts. The effect only
 * runs when `ref.current` is mounted at that moment, so render the element together with `isOpen`.
 *
 * Rendering: put the layer inside the dialog it opens from, or in a portal that is a direct
 * child of `<body>`; the hook marks such a node `data-react-aria-top-layer` so an open HeroUI
 * modal does not inert it. The element should also carry `role="dialog"`, `aria-modal` (modal
 * layers) and a name; the hook does not set them.
 *
 * Usage: `const ref = useRef<HTMLDivElement>(null); useDialogFocus(ref, { isOpen, onClose })`
 */
export const useDialogFocus = (
  ref: RefObject<HTMLElement | null>,
  { isOpen, onClose, modal = true, autoFocus = true }: DialogFocusOptions
) => {
  const onCloseRef = useRef(onClose)
  useLayoutEffect(() => {
    onCloseRef.current = onClose
  })

  useLayoutEffect(() => {
    const container = ref.current
    if (!isOpen || !container) return

    // A previous close (or StrictMode's simulated unmount) leaves the element inert.
    container.inert = false
    const opener = findOpener(container)
    const layer = focusLayers.push(modal)
    const restoreInert = modal ? inertOutside(container) : null

    container.setAttribute('data-focus-layer', '')
    const markTopLayer =
      container.parentElement === document.body &&
      !container.hasAttribute('data-react-aria-top-layer')
    if (markTopLayer) container.setAttribute('data-react-aria-top-layer', '')
    const addedTabIndex = !container.hasAttribute('tabindex')
    if (addedTabIndex) container.tabIndex = -1

    if (autoFocus) focusIn(container)
    // The element can still be animating in (or display:none for a frame): retry once.
    const frame = autoFocus
      ? requestAnimationFrame(() => focusIn(container))
      : 0

    const handleKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || !focusLayers.isTop(layer)) return

      if (event.key === 'Escape' && !event.isComposing && onCloseRef.current) {
        event.preventDefault()
        event.stopPropagation()
        // Holding the key down must not fire onClose repeatedly.
        if (!event.repeat) onCloseRef.current?.()

        return
      }

      if (event.key !== 'Tab' || !modal) return
      const active = document.activeElement
      if (active && active !== document.body && !container.contains(active))
        return

      const tabbables = getTabbables(container)
      if (tabbables.length === 0) {
        event.preventDefault()
        container.focus({ preventScroll: true })

        return
      }
      const index = tabbables.indexOf(active as HTMLElement)
      const target = tabWrapTarget(index, tabbables.length, event.shiftKey)
      if (target !== null) {
        event.preventDefault()
        tabbables[target]?.focus({ preventScroll: true })
      }
    }
    // On the element first, so the key never reaches a HeroUI modal's handler above it; on the
    // document as well, for when focus has fallen to <body>.
    container.addEventListener('keydown', handleKey)
    document.addEventListener('keydown', handleKey)

    return () => {
      cancelAnimationFrame(frame)
      container.removeEventListener('keydown', handleKey)
      document.removeEventListener('keydown', handleKey)
      focusLayers.remove(layer)
      restoreInert?.()
      container.removeAttribute('data-focus-layer')
      if (markTopLayer) container.removeAttribute('data-react-aria-top-layer')
      if (addedTabIndex) container.removeAttribute('tabindex')
      // An exiting layer must not be tabbable while it fades out.
      if (container.isConnected) container.inert = true

      const active = document.activeElement
      const focusLost =
        !active ||
        active === document.body ||
        !active.isConnected ||
        container.contains(active)
      if (!focusLost) return

      if (opener?.isConnected && !opener.closest('[inert]'))
        opener.focus({ preventScroll: true })
      else focusMain()
    }
  }, [isOpen, modal, autoFocus, ref])
}
