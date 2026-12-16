import { useEffect } from 'react'
import { pushPageTitle } from '../routing/pageTitleStore'

/**
 * Names the page after something known only at runtime (a recipe title). While mounted with a
 * non-empty `title` it replaces the route's title in `document.title`; when it unmounts or the
 * title is empty the route title comes back. Overlays stack: the most recent one wins.
 *
 * Usage: `usePageTitle(recipe?.title)`
 */
export const usePageTitle = (title: string | null | undefined) => {
  useEffect(() => {
    if (!title) return

    return pushPageTitle(title)
  }, [title])
}
