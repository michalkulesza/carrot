import { useKeyboardScroll } from './useKeyboardScroll'
import { useModeTransition } from './useModeTransition'
import { useScrollAnchor } from './useScrollAnchor'

// Scroll state shared by the persistent recipe page and the edit draft (which runs its mode switches through `transition`).
export const useRecipePageScroll = (topInset: number) => {
  const keyboardScroll = useKeyboardScroll()
  const anchor = useScrollAnchor({
    scrollRef: keyboardScroll.scrollRef,
    offsetRef: keyboardScroll.offsetRef,
    topInset,
    markProgrammaticScroll: keyboardScroll.markProgrammaticScroll,
  })
  const transition = useModeTransition(anchor)

  return { keyboardScroll, anchor, transition }
}

export type RecipePageScroll = ReturnType<typeof useRecipePageScroll>
