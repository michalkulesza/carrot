let closeOpenMenu: (() => void) | null = null

/** Registers the menu that just opened, closing whichever menu was open before. Returns its unregister. */
export const registerOpenMenu = (close: () => void) => {
  const previous = closeOpenMenu
  closeOpenMenu = close
  previous?.()

  return () => {
    if (closeOpenMenu === close) closeOpenMenu = null
  }
}
