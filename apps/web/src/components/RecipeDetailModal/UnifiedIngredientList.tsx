import { useId, useMemo, useState } from 'react'
import { ChevronDown, ChevronUp } from 'react-feather'
import { useTranslation } from 'react-i18next'
import type { SaveComponent } from '@carrot/shared/types'
import {
  hasIngredientConversions,
  resolveUnitMode,
} from '@carrot/shared/utils/unitConversions'
import { getIngredientQuantityCount } from '@carrot/shared/utils/ingredientUtils'
import {
  displayIngredientWithLocalizedUnit,
  getConversionAt,
  getScaledIngredientValues,
} from './helpers'
import ConversionLegend from './ConversionLegend'
import ConversionMarker from './ConversionMarker'
import { formatIngredientParts } from '../../utils/ingredientDisplay'
import { FOCUS_RING } from '../../utils/focusRing'
import { effectiveAllergenFlag } from '@carrot/shared/utils/allergenKeys'
import LinkedAllergenBadges from './LinkedAllergenBadges'
import LinkedRecipeLink from './LinkedRecipeLink'

const TEXT_SIZE_CLASSES = [
  'text-sm',
  'text-body',
  'text-subtitle',
  'text-title',
  'text-display',
] as const

interface UnifiedIngredient {
  component: SaveComponent
  componentIndex: number
  ingredient: string
  ingredientIndex: number
}

const UnifiedIngredientList = ({
  components,
  unitSystem,
  showOriginal = false,
  servingScale,
  activeAllergens,
  addMode,
  sessionAdded,
  checkedIngredients,
  onToggleIngredient,
  onAddIngredient,
  onAddAllIngredients,
  fontSizeIndex,
  collapsible = false,
  onOpenRecipe,
  recipeId,
}: {
  components: SaveComponent[]
  unitSystem: string
  showOriginal?: boolean
  servingScale: number
  activeAllergens: string[]
  addMode: boolean
  sessionAdded: Set<string>
  checkedIngredients: Set<string>
  onToggleIngredient: (key: string) => void
  onAddIngredient: (componentIndex: number, ingredientIndex: number) => void
  onAddAllIngredients: () => void
  fontSizeIndex: number
  collapsible?: boolean
  onOpenRecipe?: (id: string) => void
  recipeId?: string
}) => {
  const { t } = useTranslation()
  const listId = useId()
  const [expanded, setExpanded] = useState(!collapsible)
  const mode = resolveUnitMode(unitSystem, showOriginal)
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
  const ingredients = useMemo<UnifiedIngredient[]>(
    () =>
      components.flatMap((component, componentIndex) =>
        getScaledIngredientValues(component, mode, servingScale).map(
          (ingredient, ingredientIndex) => ({
            component,
            componentIndex,
            ingredient,
            ingredientIndex,
          })
        )
      ),
    [components, servingScale, mode]
  )
  const allIngredientsAdded =
    ingredients.length > 0 &&
    ingredients.every(({ componentIndex, ingredientIndex }) =>
      sessionAdded.has(`${componentIndex}-${ingredientIndex}`)
    )

  const showLegend =
    !showOriginal && hasIngredientConversions(components, unitSystem)

  if (ingredients.length === 0) return null

  return (
    <section className="mt-8 mb-5">
      <div className="flex items-center justify-between mb-1">
        {collapsible ? (
          <h2 className="flex-1">
            <button
              type="button"
              onClick={() => setExpanded((current) => !current)}
              aria-expanded={expanded}
              className={`flex min-h-11 w-full items-center justify-between text-left text-sm font-semibold text-ink-secondary ${FOCUS_RING}`}
            >
              <span>{t('recipes.allIngredients')}</span>
              {expanded ? (
                <ChevronUp size={20} aria-hidden="true" />
              ) : (
                <ChevronDown size={20} aria-hidden="true" />
              )}
            </button>
          </h2>
        ) : (
          <h2 className="text-xs font-semibold uppercase text-ink-tertiary">
            {t('recipes.sectionIngredients')}
          </h2>
        )}
        {expanded && addMode && (
          <button
            type="button"
            onClick={onAddAllIngredients}
            disabled={allIngredientsAdded}
            className="text-sm font-medium text-action-ink hover:underline cursor-pointer disabled:text-ink-tertiary disabled:no-underline disabled:cursor-default px-1 py-0.5"
          >
            {allIngredientsAdded
              ? t('shoppingList.addedToList')
              : t('shoppingList.addAll')}
          </button>
        )}
      </div>
      {expanded && showLegend && (
        <ConversionLegend unitSystem={unitSystem} className="mb-2" />
      )}
      {expanded && (
        <ul className="space-y-1">
          {ingredients.map(
            ({ component, componentIndex, ingredient, ingredientIndex }) => {
              const key = `${componentIndex}-${ingredientIndex}`
              const flag = effectiveAllergenFlag(
                component.ingredient_flags?.[ingredientIndex]
              )
              const link = component.ingredient_links?.[ingredientIndex]
              const linkKind =
                component.ingredient_link_kinds?.[ingredientIndex]
              const linkLabel =
                linkKind === 'external'
                  ? t('recipes.openLink')
                  : t('recipes.openLinkedRecipe')
              const conversion = getConversionAt(
                component,
                unitSystem,
                ingredientIndex
              )
              const parts = formatIngredientParts(ingredient, translateUnit)
              const added = sessionAdded.has(key)
              const checked = checkedIngredients.has(key)
              const addButtonLabel = added
                ? t('shoppingList.addedToList')
                : t('shoppingList.addToList')

              return (
                <li
                  key={key}
                  className={`flex items-start gap-2 ${TEXT_SIZE_CLASSES[fontSizeIndex]}`}
                >
                  <input
                    id={`${listId}-ing-${key}`}
                    type="checkbox"
                    checked={checked}
                    onChange={() => onToggleIngredient(key)}
                    aria-label={formatIngredient(ingredient)}
                    className="mt-1 h-4 w-4 shrink-0 accent-action"
                  />
                  <label
                    htmlFor={`${listId}-ing-${key}`}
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
                      formatIngredient(ingredient)
                    )}
                  </label>
                  {link && (
                    <LinkedRecipeLink
                      url={link}
                      kind={linkKind}
                      recipeId={component.linked_recipe_ids?.[ingredientIndex]}
                      parentRecipeId={recipeId}
                      onOpenRecipe={onOpenRecipe}
                      className="shrink-0 cursor-pointer text-xs font-medium text-action-ink underline"
                    >
                      {linkLabel}
                    </LinkedRecipeLink>
                  )}
                  <LinkedAllergenBadges
                    allergens={flag?.linked_allergens}
                    activeAllergens={activeAllergens}
                  />
                  {addMode && (
                    <button
                      type="button"
                      onClick={
                        added
                          ? undefined
                          : () =>
                              onAddIngredient(componentIndex, ingredientIndex)
                      }
                      aria-label={`${addButtonLabel}: ${formatIngredient(ingredient)}`}
                      className={`shrink-0 -mt-0.5 -mr-1 flex items-center justify-center w-7 h-7 rounded-full transition-colors ${
                        added
                          ? 'text-success-check cursor-default'
                          : 'text-action-ink hover:bg-action/10 hover:text-action-hover cursor-pointer'
                      }`}
                    >
                      <span aria-hidden="true">{added ? '✓' : '+'}</span>
                    </button>
                  )}
                </li>
              )
            }
          )}
        </ul>
      )}
    </section>
  )
}

export default UnifiedIngredientList
