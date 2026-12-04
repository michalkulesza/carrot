const FADE_CLASS =
  'transition-opacity duration-300 motion-reduce:transition-none'

export const getFadeClass = (folded: boolean) =>
  `${FADE_CLASS} ${folded ? 'opacity-0' : 'opacity-100'}`

export const FOCUS_RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action'
