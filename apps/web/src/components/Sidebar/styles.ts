const FADE_CLASS =
  'transition-opacity duration-300 motion-reduce:transition-none'

export const getFadeClass = (folded: boolean) =>
  `${FADE_CLASS} ${folded ? 'opacity-0' : 'opacity-100'}`

/** Subtle hover wash for clickable rows/icon buttons; theme-aware via the sidebar-hover token. */
export const HOVER_WASH =
  'cursor-pointer transition-colors motion-reduce:transition-none hover:bg-sidebar-hover aria-disabled:cursor-default aria-disabled:hover:bg-transparent disabled:cursor-default disabled:hover:bg-transparent'

export const FOCUS_RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action'
