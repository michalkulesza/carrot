import type { MealPlanEntry } from '@carrot/shared/types'
import { proxyUrl } from '../../utils/imageUtils'
import RecipeThumb from './RecipeThumb'
import { entryTitle } from './dishEntry'

interface DishThumbProps {
  entry: MealPlanEntry
}

/** Recipe photo, or a striped tile with the first letter for a quick meal. */
const DishThumb = ({ entry }: DishThumbProps) => {
  if (entry.recipe) {
    return (
      <RecipeThumb
        src={proxyUrl(entry.recipe.thumbnail_url)}
        alt=""
        size="thumb"
        className="h-10 w-10 shrink-0 overflow-hidden rounded-[11px]"
      />
    )
  }

  return (
    <span
      aria-hidden="true"
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[11px] bg-[repeating-linear-gradient(135deg,var(--color-control)_0_6px,var(--color-control-hover)_6px_12px)] text-body font-extrabold uppercase text-ink-secondary"
    >
      {entryTitle(entry).charAt(0)}
    </span>
  )
}

export default DishThumb
