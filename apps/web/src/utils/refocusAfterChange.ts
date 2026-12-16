// Long enough to outlast the mutation and the refetch that rebuilds the list after it.
const MAX_FRAMES = 180

const isLost = (element: Element | null) =>
  !element || element === document.body || !element.isConnected

/**
 * After an action removes or relocates the focused control (delete a row, move a dish to another
 * day), moves focus to `find()` once that element exists. It waits for the DOM to settle (the
 * mutation resolves a moment after the click) and gives up if the user focused something else
 * in the meantime. A rebuilt target is refocused for a couple of seconds. `stillOurs` says whether the current focus is one of the controls that is
 * about to go away (a menu, the row itself), so it is not mistaken for a deliberate move.
 */
export const refocusAfterChange = (
  find: () => HTMLElement | null,
  stillOurs: string
) => {
  let frames = 0
  const tick = () => {
    const active = document.activeElement
    if (isLost(active)) {
      const target = find()
      // Keeps watching afterwards: a refetch can rebuild the target and drop focus again.
      target?.focus({ preventScroll: true })
    } else if (!active?.closest(stillOurs)) {
      return
    }
    if (++frames < MAX_FRAMES) requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
}
