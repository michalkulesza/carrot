import { useState } from 'react'
import { X } from 'react-feather'
import { useTranslation } from 'react-i18next'
import type { RecipeOut } from '@carrot/shared/types'
import { parseISODateLocal } from '@carrot/shared/utils/dateUtils'
import SkeletonRegion from '../../../../components/Skeleton/SkeletonRegion'
import SkeletonText from '../../../../components/Skeleton/SkeletonText'
import CategoryChips from './CategoryChips'
import FilterCard from './FilterCard'
import QuickMealRow from './QuickMealRow'
import RecipeRow from './RecipeRow'
import RecipeRowsSkeleton from './RecipeRowsSkeleton'
import SearchField from './SearchField'
import SortFilterButton from './SortFilterButton'
import { usePickerBrowse } from './usePickerBrowse'

const QUICK_MEAL_GRACE_MS = 700
// Rows rendered before "show more"; each has a thumbnail, so the full library is too heavy per keystroke.
const PAGE_SIZE = 60

interface PickerPanelProps {
  date: string
  recipes: RecipeOut[]
  /** The library is still loading its first page: show placeholders instead of "no match". */
  recipesLoading: boolean
  addedRecipeIds: ReadonlySet<string>
  onAddRecipe: (recipe: RecipeOut) => void
  onAddText: (text: string) => void
  onClose: () => void
}

const PickerPanel = ({
  date,
  recipes,
  recipesLoading,
  addedRecipeIds,
  onAddRecipe,
  onAddText,
  onClose,
}: PickerPanelProps) => {
  const { t, i18n } = useTranslation()
  const browse = usePickerBrowse(recipes)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [quickPending, setQuickPending] = useState(false)
  const [shownLimit, setShownLimit] = useState(PAGE_SIZE)

  const dayLabel = new Intl.DateTimeFormat(i18n.language, {
    weekday: 'short',
    day: 'numeric',
  }).format(parseISODateLocal(date))
  const quickText = browse.query.trim()
  const shown = browse.visibleRecipes
  const rendered = shown.slice(0, shownLimit)
  const handleShowMore = () => setShownLimit((limit) => limit + PAGE_SIZE)

  const handleAddQuick = () => {
    if (quickPending || !quickText) return

    setQuickPending(true)
    onAddText(quickText)
    browse.setQuery('')
    setTimeout(() => setQuickPending(false), QUICK_MEAL_GRACE_MS)
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="truncate text-subtitle font-bold text-ink">
            {t('mealPlan.addToDay', { day: dayLabel })}
          </h2>
          <p className="text-xs text-ink-tertiary">
            {t('mealPlan.panel.switchDayHint')}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('common.close')}
          className="flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-[11px] bg-control text-ink-secondary transition-colors motion-reduce:transition-none hover:bg-control-hover hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-action"
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>

      <SearchField value={browse.query} onChange={browse.setQuery} />
      <CategoryChips
        recipes={recipes}
        selected={browse.filters.dishType}
        onSelect={browse.selectDishType}
      />

      <div className="flex items-center justify-between gap-2">
        <SortFilterButton
          open={filtersOpen}
          badgeCount={browse.badgeCount}
          onToggle={() => setFiltersOpen((open) => !open)}
        />
        {recipesLoading ? (
          <SkeletonText className="text-xs" width="w-32" />
        ) : (
          <span className="truncate text-xs text-ink-tertiary">
            {t('mealPlan.panel.countSort', {
              count: shown.length,
              sort: t(`sort.${browse.sort}`),
            })}
          </span>
        )}
      </div>

      {filtersOpen && (
        <FilterCard
          recipes={recipes}
          browse={browse}
          shownCount={shown.length}
          onDone={() => setFiltersOpen(false)}
        />
      )}

      <div className="flex flex-col gap-0.5">
        {quickText && (
          <QuickMealRow
            text={quickText}
            disabled={quickPending}
            onAdd={handleAddQuick}
          />
        )}
        {recipesLoading && (
          <SkeletonRegion className="flex flex-col gap-0.5">
            <RecipeRowsSkeleton />
          </SkeletonRegion>
        )}
        {rendered.map((recipe) => (
          <RecipeRow
            key={recipe.id}
            recipe={recipe}
            added={addedRecipeIds.has(recipe.id)}
            onAdd={onAddRecipe}
          />
        ))}
        {shown.length > rendered.length && (
          <button
            type="button"
            onClick={handleShowMore}
            className="mt-1 cursor-pointer rounded-control px-2 py-2 text-sm font-semibold text-action-ink transition-colors motion-reduce:transition-none hover:bg-control focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-action"
          >
            {t('mealPlan.panel.showMore', {
              count: shown.length - rendered.length,
            })}
          </button>
        )}
        {!recipesLoading && shown.length === 0 && (
          <p className="px-2 py-8 text-center text-sm text-ink-tertiary">
            {t('mealPlan.panel.noMatch')}{' '}
            {browse.activeFilterCount > 0 && (
              <button
                type="button"
                onClick={browse.clearAll}
                className="font-semibold text-action-ink transition-colors motion-reduce:transition-none hover:text-action-hover focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-action"
              >
                {t('mealPlan.panel.clearFilters')}
              </button>
            )}
          </p>
        )}
      </div>
    </div>
  )
}

export default PickerPanel
