import { useTranslation } from 'react-i18next'
import { taxonomyEntries, taxonomyLabel } from '@carrot/shared/taxonomy'
import type { RecipeOut } from '@carrot/shared/types'
import { splitVisibleTags } from '../helpers'

interface RecipeTagsProps {
  taxonomy: RecipeOut['taxonomy']
}

const CHIP_CLASS =
  'shrink-0 whitespace-nowrap rounded-full bg-control px-2 py-[3px] text-[11.5px] font-semibold leading-snug text-ink-secondary'

const RecipeTags = ({ taxonomy }: RecipeTagsProps) => {
  const { t } = useTranslation()
  const { visible, hiddenCount } = splitVisibleTags(taxonomyEntries(taxonomy))

  if (visible.length === 0) return null

  return (
    <div className="mt-[5px] flex min-w-0 gap-[5px] overflow-hidden">
      {visible.map((entry) => (
        <span key={`${entry.group}:${entry.slug}`} className={CHIP_CLASS}>
          {taxonomyLabel(t, entry.group, entry.slug)}
        </span>
      ))}
      {hiddenCount > 0 && <span className={CHIP_CLASS}>+{hiddenCount}</span>}
    </div>
  )
}

export default RecipeTags
