import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FOCUS_RING } from '../../utils/focusRing'
import IngredientChecklist, {
  type IngredientChecklistProps,
} from './IngredientChecklist'
import ConversionLegend from './ConversionLegend'
import { ChevronDownIcon } from './PopupIcons'

const PEEK_THRESHOLD = 6

interface RecipeIngredientsCardProps extends IngredientChecklistProps {
  servings: number | null
  allClaimed: boolean
  onAddAll: () => void
  onToggleShoppingMode: () => void
}

const RecipeIngredientsCard = ({
  servings,
  allClaimed,
  onAddAll,
  onToggleShoppingMode,
  ...checklist
}: RecipeIngredientsCardProps) => {
  const { t } = useTranslation()
  const [expanded, setExpanded] = useState(false)
  const count = checklist.items.length
  const collapsible = count > PEEK_THRESHOLD
  const collapsed = collapsible && !expanded

  return (
    <section className="flex flex-col gap-1.5 rounded-control border border-line px-4.5 pb-2.5 pt-4">
      <div className="flex items-baseline gap-2">
        <h2 className="text-subtitle font-extrabold">
          {t('recipes.sectionIngredients')}
        </h2>
        <span className="text-sm font-semibold text-ink-tertiary">
          {count}
          {servings !== null &&
            ` · ${t('recipes.forServings', { count: servings })}`}
        </span>
        <span className="flex-1" />
        {checklist.shoppingMode && !allClaimed && (
          <button
            type="button"
            onClick={onAddAll}
            className={`mr-1 shrink-0 cursor-pointer whitespace-nowrap rounded-full px-2 py-0.5 text-meta font-bold text-action-ink transition-colors hover:bg-action-tint motion-reduce:transition-none ${FOCUS_RING}`}
          >
            {t('shoppingList.addAll')}
          </button>
        )}
        <button
          type="button"
          onClick={onToggleShoppingMode}
          className={`shrink-0 cursor-pointer whitespace-nowrap rounded-full px-2.5 py-0.5 text-meta font-bold transition-colors motion-reduce:transition-none ${FOCUS_RING} ${
            checklist.shoppingMode
              ? 'bg-action text-action-foreground hover:bg-action-hover'
              : 'text-action-ink hover:bg-action-tint'
          }`}
        >
          {checklist.shoppingMode
            ? t('shoppingList.doneAdding')
            : t('shoppingList.addToList')}
        </button>
      </div>
      {checklist.conversionLegend && (
        <ConversionLegend unitSystem={checklist.unitSystem} className="pb-1" />
      )}
      <div
        className={`relative overflow-hidden transition-[max-height] duration-300 motion-reduce:transition-none ${
          collapsed ? 'max-h-30.5' : 'max-h-150'
        }`}
      >
        <IngredientChecklist {...checklist} desktop />
        {collapsed && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-b from-surface-raised/0 to-surface-raised" />
        )}
      </div>
      {collapsible && (
        <button
          type="button"
          onClick={() => setExpanded((current) => !current)}
          aria-expanded={expanded}
          className="flex items-center gap-1.5 self-center rounded-full px-3.5 py-2 text-sm font-bold text-action-ink hover:bg-action-tint"
        >
          {expanded
            ? t('common.showLess')
            : t('recipes.showAllIngredients', { count })}
          <ChevronDownIcon
            className={`transition-transform duration-200 motion-reduce:transition-none ${expanded ? 'rotate-180' : ''}`}
          />
        </button>
      )}
    </section>
  )
}

export default RecipeIngredientsCard
