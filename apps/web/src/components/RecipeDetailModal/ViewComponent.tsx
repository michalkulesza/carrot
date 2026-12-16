import { useMemo, useState } from 'react'
import { ChevronDown, ChevronUp } from 'react-feather'
import { useTranslation } from 'react-i18next'
import type { SaveComponent } from '@carrot/shared/types'
import {
  getVariantSteps,
  hasIngredientConversions,
  resolveUnitMode,
} from '@carrot/shared/utils/unitConversions'
import { getIngredientQuantityCount } from '@carrot/shared/utils/ingredientUtils'
import {
  INTERNAL_COMPONENT_NAMES,
  TEXT_SIZE_CLASSES,
  displayIngredientWithLocalizedUnit,
  getConversionAt,
  getScaledIngredientValues,
} from './helpers'
import ConversionLegend from './ConversionLegend'
import ConversionMarker from './ConversionMarker'
import { formatIngredientParts } from '../../utils/ingredientDisplay'
import { FOCUS_RING } from '../../utils/focusRing'
import StepText from './StepText'

interface ViewComponentProps {
  comp: SaveComponent
  unitSystem: string
  showOriginal?: boolean
  single: boolean
  recipeId: string
  recipeTitle: string
  componentIndex: number
  addMode?: boolean
  sessionAdded?: Set<string>
  checkedIngredients: Set<string>
  onToggleIngredient: (key: string) => void
  onAddIngredient?: (ii: number) => void
  onAddAllIngredients?: () => void
  fontSizeIndex: number
  servingScale: number
  collapsible?: boolean
  showIngredients?: boolean
  showGroupHeader?: boolean
}

const SubHeading = ({
  nested,
  className = '',
  children,
}: {
  nested: boolean
  className?: string
  children: string
}) => {
  const Tag = nested ? 'h3' : 'h2'

  return (
    <Tag
      className={`text-xs font-semibold uppercase text-ink-tertiary ${className}`.trim()}
    >
      {children}
    </Tag>
  )
}

const ViewComponent = ({
  comp,
  unitSystem,
  showOriginal = false,
  single,
  recipeId,
  recipeTitle,
  componentIndex,
  addMode = false,
  sessionAdded,
  checkedIngredients,
  onToggleIngredient,
  onAddIngredient,
  onAddAllIngredients,
  fontSizeIndex,
  servingScale,
  collapsible = false,
  showIngredients = true,
  showGroupHeader = true,
}: ViewComponentProps) => {
  const { t } = useTranslation()
  const translateUnit = (unit: string, qty: string) =>
    t(`units.${unit}`, {
      count:
        ['cl', 'piece', 'sprig', 'leaf', 'sheet'].includes(unit) && qty
          ? getIngredientQuantityCount(qty)
          : 1,
      defaultValue: unit,
    })
  const formatIngredient = (ingredient: string) =>
    displayIngredientWithLocalizedUnit(ingredient, translateUnit)
  const [ingredientsExpanded, setIngredientsExpanded] = useState(true)
  const displayName = INTERNAL_COMPONENT_NAMES.has(comp.name) ? '' : comp.name
  const mode = resolveUnitMode(unitSystem, showOriginal)
  const ingredients = useMemo(
    () => getScaledIngredientValues(comp, mode, servingScale),
    [comp, servingScale, mode]
  )
  const steps = getVariantSteps(comp, mode)
  const showLegend =
    !showOriginal && hasIngredientConversions([comp], unitSystem)

  const allIngredientsAdded = ingredients.every((_, i) =>
    sessionAdded?.has(`${componentIndex}-${i}`)
  )

  if (!showIngredients && steps.length === 0) return null
  const hasGroupHeading =
    showGroupHeader && (collapsible || (!single && Boolean(displayName)))

  return (
    <div className="mb-5">
      {showGroupHeader && collapsible ? (
        <h2>
          <button
            type="button"
            onClick={() => setIngredientsExpanded((current) => !current)}
            aria-expanded={ingredientsExpanded}
            className={`w-full min-h-11 flex items-center justify-between text-left text-sm font-semibold text-ink-secondary ${FOCUS_RING}`}
          >
            <span>{displayName || t('recipes.sectionIngredients')}</span>
            {ingredientsExpanded ? (
              <ChevronUp size={20} aria-hidden="true" />
            ) : (
              <ChevronDown size={20} aria-hidden="true" />
            )}
          </button>
        </h2>
      ) : (
        showGroupHeader &&
        !single &&
        displayName && (
          <h2 className="text-sm font-semibold text-ink-secondary mb-2">
            {displayName}
          </h2>
        )
      )}
      {showIngredients && ingredientsExpanded && ingredients.length > 0 && (
        <>
          <div className="flex items-center justify-between mb-1">
            <SubHeading nested={hasGroupHeading}>
              {t('recipes.sectionIngredients')}
            </SubHeading>
            {addMode && (
              <button
                type="button"
                onClick={onAddAllIngredients}
                disabled={allIngredientsAdded}
                className="text-sm font-medium text-action-ink hover:underline cursor-pointer disabled:text-ink-placeholder disabled:no-underline disabled:cursor-default px-1 py-0.5"
              >
                {allIngredientsAdded
                  ? t('shoppingList.addedToList')
                  : t('shoppingList.addAll')}
              </button>
            )}
          </div>
          {showLegend && (
            <ConversionLegend unitSystem={unitSystem} className="mb-2" />
          )}
          <ul className="space-y-1 mb-3">
            {ingredients.map((ing, i) => {
              const key = `${componentIndex}-${i}`
              const conversion = getConversionAt(comp, unitSystem, i)
              const parts = formatIngredientParts(ing, translateUnit)
              const added = sessionAdded?.has(`${componentIndex}-${i}`) ?? false
              const checked = checkedIngredients.has(key)
              const addButtonLabel = added
                ? t('shoppingList.addedToList')
                : t('shoppingList.addToList')

              return (
                <li
                  key={i}
                  className={`flex items-start gap-2 ${TEXT_SIZE_CLASSES[fontSizeIndex]}`}
                >
                  <input
                    id={`${recipeId}-ing-${key}`}
                    type="checkbox"
                    checked={checked}
                    onChange={() => onToggleIngredient(key)}
                    aria-label={formatIngredient(ing)}
                    className="mt-1 h-4 w-4 shrink-0 accent-action"
                  />
                  <label
                    htmlFor={`${recipeId}-ing-${key}`}
                    className={`flex-1 transition-colors ${
                      checked ? 'text-ink-tertiary line-through' : ''
                    }`}
                  >
                    {conversion ? (
                      <>
                        <ConversionMarker
                          conversion={conversion}
                          unitSystem={unitSystem}
                          showOriginal={showOriginal}
                          servingScale={servingScale}
                          amount={parts.amount}
                          name={parts.name}
                        />{' '}
                        {parts.name}
                      </>
                    ) : (
                      formatIngredient(ing)
                    )}
                  </label>
                  {addMode && (
                    <button
                      type="button"
                      onClick={added ? undefined : () => onAddIngredient?.(i)}
                      aria-label={`${addButtonLabel}: ${formatIngredient(ing)}`}
                      className={`shrink-0 -mt-0.5 -mr-1 flex items-center justify-center w-7 h-7 rounded-full transition-colors ${
                        added
                          ? 'text-success-check cursor-default'
                          : 'text-action-ink hover:bg-action/10 hover:text-action-hover cursor-pointer'
                      }`}
                    >
                      {added ? (
                        <svg
                          width="18"
                          height="18"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.5"
                          aria-hidden="true"
                        >
                          <path d="M20 6 9 17l-5-5" />
                        </svg>
                      ) : (
                        <svg
                          width="18"
                          height="18"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          aria-hidden="true"
                        >
                          <path d="M12 5v14M5 12h14" />
                        </svg>
                      )}
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
        </>
      )}
      {steps.length > 0 && (
        <>
          <SubHeading nested={hasGroupHeading} className="mb-1">
            {t('recipes.steps')}
          </SubHeading>
          <ol className="space-y-2">
            {steps.map((step, i) => {
              const timerId = `${recipeId}-c${componentIndex}-s${i}`

              return (
                <li
                  key={i}
                  id={`timer-step-${componentIndex}-${i}`}
                  className={`flex items-start gap-2 rounded-md ${TEXT_SIZE_CLASSES[fontSizeIndex]} transition-colors duration-300`}
                >
                  <span className="text-ink-tertiary font-medium shrink-0">
                    {i + 1}.
                  </span>
                  <StepText
                    step={step}
                    timerId={timerId}
                    recipeId={recipeId}
                    recipeTitle={recipeTitle}
                    componentIndex={componentIndex}
                    stepIndex={i}
                  />
                </li>
              )
            })}
          </ol>
        </>
      )}
    </div>
  )
}

export default ViewComponent
