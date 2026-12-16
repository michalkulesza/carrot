/**
 * Makes everything on the page except `keep` (and its ancestors) inert, so a modal layer cannot
 * be tabbed out of or clicked through. Returns the undo function.
 *
 * - Reference counted per element, so nested layers can overlap and close in any order.
 * - Elements that were already inert before us (e.g. behind a HeroUI modal) are never un-inerted.
 * - The live announcer and React Aria top-layer regions (toasts) stay available, exactly like
 *   React Aria's own `ariaHideOutside`. A registered focus layer is NOT exempt, so a layer
 *   opened later does inert the earlier one.
 */
const counts = new WeakMap<Element, { count: number; owned: boolean }>()

const ALWAYS_VISIBLE = '[data-live-announcer], [data-react-aria-top-layer]'

const isAlwaysVisible = (element: Element) =>
  element.matches(ALWAYS_VISIBLE) && !element.hasAttribute('data-focus-layer')

const SKIPPED_TAGS = new Set(['SCRIPT', 'STYLE', 'LINK', 'META', 'TEMPLATE'])

const hide = (element: HTMLElement, hidden: HTMLElement[]) => {
  const entry = counts.get(element)
  if (entry) {
    entry.count += 1
  } else {
    // Someone else (React Aria, the exit animation) already made it inert: borrow, don't own.
    counts.set(element, { count: 1, owned: !element.inert })
    element.inert = true
  }
  hidden.push(element)
}

const walk = (
  parent: Element,
  keep: ReadonlySet<Element>,
  hidden: HTMLElement[]
) => {
  for (const child of Array.from(parent.children)) {
    if (!(child instanceof HTMLElement) || SKIPPED_TAGS.has(child.tagName))
      continue
    if (keep.has(child) || isAlwaysVisible(child)) continue

    // An ancestor of something we keep must stay interactive; look inside it instead.
    const containsKept =
      [...keep].some((node) => child.contains(node)) ||
      Array.from(child.querySelectorAll(ALWAYS_VISIBLE)).some(
        (node) => !node.hasAttribute('data-focus-layer')
      )
    if (containsKept) walk(child, keep, hidden)
    else hide(child, hidden)
  }
}

export const inertOutside = (element: HTMLElement): (() => void) => {
  const hidden: HTMLElement[] = []
  walk(document.body, new Set([element]), hidden)

  return () => {
    for (const node of hidden) {
      const entry = counts.get(node)
      if (!entry) continue
      if (entry.count > 1) {
        entry.count -= 1
        continue
      }
      counts.delete(node)
      if (entry.owned) node.inert = false
    }
  }
}
