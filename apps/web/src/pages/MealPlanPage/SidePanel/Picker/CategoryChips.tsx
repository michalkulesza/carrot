import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import type { RecipeOut } from '@carrot/shared/types'
import {
  availableGroups,
  taxonomyLabel,
  type DishType,
} from '@carrot/shared/taxonomy'

interface CategoryChipsProps {
  recipes: RecipeOut[]
  selected: DishType | null
  onSelect: (dishType: DishType | null) => void
}

const chipClass = (active: boolean) =>
  `h-[30px] shrink-0 whitespace-nowrap rounded-[15px] px-3 text-[13px] font-semibold transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-action ${
    active
      ? 'bg-fill-strong text-fill-strong-ink'
      : 'bg-control text-ink-body hover:bg-control-hover'
  }`

const CategoryChips = ({ recipes, selected, onSelect }: CategoryChipsProps) => {
  const { t } = useTranslation()
  const dishTypes = useMemo(() => availableGroups(recipes).dishTypes, [recipes])
  const visible =
    selected && !dishTypes.includes(selected)
      ? [...dishTypes, selected]
      : dishTypes

  if (visible.length === 0) return null

  return (
    <div
      role="group"
      aria-label={t('recipes.dishTypeFilter')}
      className="flex gap-1.5 overflow-x-auto scrollbar-hide"
    >
      <button
        type="button"
        aria-pressed={selected === null}
        onClick={() => onSelect(null)}
        className={chipClass(selected === null)}
      >
        {t('browse.all')}
      </button>
      {visible.map((dishType) => (
        <button
          key={dishType}
          type="button"
          aria-pressed={selected === dishType}
          onClick={() => onSelect(dishType)}
          className={chipClass(selected === dishType)}
        >
          {taxonomyLabel(t, 'dishType', dishType)}
        </button>
      ))}
    </div>
  )
}

export default CategoryChips
