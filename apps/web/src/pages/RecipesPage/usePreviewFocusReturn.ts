import { useEffect, useRef } from 'react'
import { focusMain } from '../../utils/mainLandmark'

/** The primary button of a recipe's card or row (see `data-recipe-primary`). */
const findPrimary = (recipeId: string) =>
  document.querySelector<HTMLElement>(
    `[data-recipe-id="${CSS.escape(recipeId)}"] [data-recipe-primary]`
  )

/**
 * When the preview closes, puts focus back on the card or row that opened it. In grid view the
 * card was unmounted while the preview was open, and the close button unmounts with the panel, so
 * focus would otherwise fall to <body>. If the user already moved focus somewhere real (Escape
 * from a row, for instance) it is left alone. Falls back to <main> when the recipe is gone.
 */
export const usePreviewFocusReturn = (previewId: string | null) => {
  const previous = useRef<string | null>(null)

  useEffect(() => {
    const closedId = previous.current
    previous.current = previewId
    if (previewId !== null || closedId === null) return

    const active = document.activeElement
    const focusLost =
      !active ||
      active === document.body ||
      !active.isConnected ||
      active.closest('[data-recipe-preview]') !== null
    if (!focusLost) return

    const target = findPrimary(closedId)
    if (target) target.focus({ preventScroll: true })
    else focusMain()
  }, [previewId])
}
