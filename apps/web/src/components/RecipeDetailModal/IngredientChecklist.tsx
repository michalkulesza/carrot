import { Spinner } from '@heroui/react'
import { useTranslation } from 'react-i18next'
import { effectiveAllergenFlag } from '@carrot/shared/utils/allergenKeys'
import { FOCUS_RING } from '../../utils/focusRing'
import AllergenPopover from './AllergenPopover'
import ConversionMarker from './ConversionMarker'
import { getConversionAt } from './helpers'
import IngredientLineText from './IngredientLineText'
import type { IngredientAddStatuses } from './ingredientAddStatus'
import LinkedAllergenBadges from './LinkedAllergenBadges'
import LinkedRecipeLink from './LinkedRecipeLink'
import { CheckIcon, HelpIcon, PlusIcon } from './PopupIcons'
import type {
  IngredientParts,
  UnifiedIngredient,
} from './useUnifiedIngredients'

export interface IngredientChecklistProps {
  items: UnifiedIngredient[]
  formatParts: (ingredient: string) => IngredientParts
  checkedIngredients: Set<string>
  onToggleIngredient: (key: string) => void
  onReplaceIngredient: (
    componentIndex: number,
    ingredientIndex: number,
    substitute: string
  ) => void
  onRestoreIngredient: (componentIndex: number, ingredientIndex: number) => void
  activeAllergens: string[]
  unitSystem: string
  showOriginal: boolean
  conversionLegend: boolean
  servingScale: number
  shoppingMode: boolean
  addStatuses: IngredientAddStatuses
  onAddIngredient: (componentIndex: number, ingredientIndex: number) => void
  allergenUncertain?: boolean
  allergenChecking?: boolean
  onOpenRecipe?: (id: string) => void
  recipeId: string
}

interface IngredientChecklistViewProps extends IngredientChecklistProps {
  desktop: boolean
}

type RowState = 'plus' | 'pending' | 'added' | 'check'

const rowState = (
  shoppingMode: boolean,
  addStatus: 'pending' | 'added' | undefined
): RowState => {
  if (!shoppingMode) return 'check'

  return addStatus ?? 'plus'
}

const CLICKABLE =
  'cursor-pointer transition-colors motion-reduce:transition-none'

const boxStyle = (state: RowState, checked: boolean): string => {
  if (state === 'plus')
    return `${CLICKABLE} ${FOCUS_RING} border-action bg-action-tint text-action-ink hover:border-action-hover hover:bg-action-hover hover:text-action-foreground`
  if (state === 'pending')
    return 'cursor-wait border-action bg-action-tint text-action-ink'
  if (state === 'added')
    return 'cursor-default border-success-check/50 bg-success-check'
  if (checked)
    return `${CLICKABLE} ${FOCUS_RING} border-action bg-action hover:bg-action-hover`

  return `${CLICKABLE} ${FOCUS_RING} border-input-border bg-surface-raised hover:border-action`
}

const IngredientChecklist = ({
  items,
  formatParts,
  checkedIngredients,
  onToggleIngredient,
  onReplaceIngredient,
  onRestoreIngredient,
  activeAllergens,
  unitSystem,
  showOriginal,
  servingScale,
  shoppingMode,
  addStatuses,
  onAddIngredient,
  allergenUncertain = false,
  allergenChecking = false,
  onOpenRecipe,
  recipeId,
  desktop,
}: IngredientChecklistViewProps) => {
  const { t } = useTranslation()
  const boxLabel = (state: RowState, formatted: string) => {
    if (state === 'plus') return `${t('shoppingList.addToList')}: ${formatted}`
    if (state === 'added')
      return `${t('shoppingList.addedToList')}: ${formatted}`

    return formatted
  }
  const box = desktop
    ? 'h-4.5 w-4.5 rounded-[5px]'
    : 'h-5.5 w-5.5 rounded-[7px]'

  return (
    <ul
      className={desktop ? 'grid grid-cols-2 gap-x-7 gap-y-1' : 'flex flex-col'}
    >
      {items.map(
        ({ key, component, componentIndex, ingredient, ingredientIndex }) => {
          const state = rowState(shoppingMode, addStatuses.get(key))
          const checked =
            state === 'added' ||
            (state === 'check' && checkedIngredients.has(key))
          const locked = state === 'pending' || state === 'added'
          const flag = effectiveAllergenFlag(
            component.ingredient_flags?.[ingredientIndex]
          )
          const { amount, name } = formatParts(ingredient)
          const formatted = `${amount} ${name}`.trim()
          const conversion = getConversionAt(
            component,
            unitSystem,
            ingredientIndex
          )
          const link = component.ingredient_links?.[ingredientIndex]
          const linkedRecipeId = component.linked_recipe_ids?.[ingredientIndex]
          const linkKind = component.ingredient_link_kinds?.[ingredientIndex]
          const isExternalLink = linkKind === 'external'
          const linkLabel = isExternalLink
            ? t('recipes.openLink')
            : t('recipes.openLinkedRecipe')
          const handleClick = () => {
            if (state === 'plus')
              onAddIngredient(componentIndex, ingredientIndex)
            else if (state === 'check') onToggleIngredient(key)
          }

          return (
            <li
              key={key}
              className={`flex items-center border-b border-line ${
                desktop ? 'gap-3 py-2' : 'min-h-(--size-control) gap-3.5'
              }`}
            >
              <button
                type="button"
                role="checkbox"
                aria-checked={checked}
                aria-label={boxLabel(state, formatted)}
                aria-busy={state === 'pending' || undefined}
                aria-disabled={locked || undefined}
                onClick={handleClick}
                className={`relative flex shrink-0 items-center justify-center border-[1.5px] before:absolute before:-inset-1 before:content-[''] ${box} ${boxStyle(state, checked)}`}
              >
                {state === 'plus' && <PlusIcon size={desktop ? 11 : 13} />}
                {state === 'pending' && (
                  <Spinner
                    size="sm"
                    className={desktop ? 'size-2.5' : 'size-3'}
                  />
                )}
                {checked && <CheckIcon size={desktop ? 11 : 12} />}
              </button>
              <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
                <span
                  className={`text-body ${
                    state === 'check' && checked
                      ? 'text-ink-tertiary line-through'
                      : 'text-ink'
                  }`}
                >
                  <IngredientLineText struck={state === 'added'}>
                    {conversion ? (
                      <ConversionMarker
                        conversion={conversion}
                        unitSystem={unitSystem}
                        showOriginal={showOriginal}
                        servingScale={servingScale}
                        amount={amount}
                        name={name}
                        className="font-extrabold"
                      />
                    ) : (
                      amount && <b className="font-extrabold">{amount}</b>
                    )}{' '}
                    {name}
                  </IngredientLineText>
                  {allergenUncertain &&
                    link &&
                    !isExternalLink &&
                    !flag?.linked_allergens && (
                      <span
                        role="img"
                        aria-label={t('recipes.allergensUncertain')}
                        title={t('recipes.allergensUncertain')}
                        className="ml-1.5 inline-block align-[-2px] text-allergen-ink"
                      >
                        <HelpIcon size={15} />
                      </span>
                    )}
                </span>
                {link && (
                  <LinkedRecipeLink
                    url={link}
                    kind={linkKind}
                    recipeId={linkedRecipeId}
                    parentRecipeId={recipeId}
                    onOpenRecipe={onOpenRecipe}
                    className="inline-flex items-center gap-1 rounded-full bg-action-tint px-2.5 py-0.5 text-xs font-bold text-action-tint-ink hover:bg-action-tint"
                  >
                    <svg
                      width="11"
                      height="11"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M7 17 17 7M8 7h9v9" />
                    </svg>
                    {linkLabel}
                  </LinkedRecipeLink>
                )}
              </div>
              <LinkedAllergenBadges
                pill
                allergens={flag?.linked_allergens}
                activeAllergens={activeAllergens}
              />
              <AllergenPopover
                pill
                flag={flag}
                activeAllergens={activeAllergens}
                recipeId={recipeId}
                componentIndex={componentIndex}
                ingredientIndex={ingredientIndex}
                ingredientText={ingredient}
                checking={allergenChecking}
                onReplace={(substitute) =>
                  onReplaceIngredient(
                    componentIndex,
                    ingredientIndex,
                    substitute
                  )
                }
                onRestore={() =>
                  onRestoreIngredient(componentIndex, ingredientIndex)
                }
              />
            </li>
          )
        }
      )}
    </ul>
  )
}

export default IngredientChecklist
