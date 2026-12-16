const FADE_CLASS =
  'transition-opacity duration-300 motion-reduce:transition-none'

export const getFadeClass = (folded: boolean) =>
  `${FADE_CLASS} ${folded ? 'opacity-0' : 'opacity-100'}`

/** Subtle hover wash for clickable rows/icon buttons; theme-aware via the overlay-hover token. */
export const HOVER_WASH =
  'cursor-pointer transition-colors motion-reduce:transition-none hover:bg-overlay-hover aria-disabled:cursor-default aria-disabled:hover:bg-transparent disabled:cursor-default disabled:hover:bg-transparent'

export { FOCUS_RING } from '../../utils/focusRing'
