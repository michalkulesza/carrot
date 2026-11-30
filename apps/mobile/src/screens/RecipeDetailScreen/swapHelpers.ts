import type { TFunction } from 'i18next'
import type { UseQueryResult } from '@tanstack/react-query'
import { getErrorStatus } from '@carrot/shared/api/errors'
import { allergenShortLabel, isAllergenActive, matchedAllergens } from '@carrot/shared/utils/allergenKeys'
import { scaleIngredientQuantity } from '@carrot/shared/utils/ingredientScaling'
import { splitIngredient, type IngredientEntry } from './helpers'

export type SubstituteState = { status: 'loading' } | { status: 'ready'; substitute: string } | { status: 'none' | 'error' }

export type SubstituteStatus = SubstituteState['status']

export interface SubstituteResult {
  state: SubstituteState
  errorUpdatedAt: number
}

const NOT_FOUND = 404

export const toSubstituteResult = ({
  data,
  error,
  isError,
  isFetching,
  errorUpdatedAt,
}: Pick<UseQueryResult<string>, 'data' | 'error' | 'isError' | 'isFetching' | 'errorUpdatedAt'>): SubstituteResult => {
  if (data !== undefined) return { state: { status: 'ready', substitute: data }, errorUpdatedAt }
  if (!isError || isFetching) return { state: { status: 'loading' }, errorUpdatedAt }

  return { state: { status: getErrorStatus(error) === NOT_FOUND ? 'none' : 'error' }, errorUpdatedAt }
}

export interface SwapItem {
  key: string
  componentIndex: number
  ingredientIndex: number
  groupName: string | null
  oldIngredient: string
  newIngredient: string
  substitute: string | null
}

export interface SwapPlan {
  allergens: string[]
  target: SwapItem
  others: SwapItem[]
  status: SubstituteStatus
  pending: boolean
}

const keepUnit = (unit: string) => unit
const ALLERGEN_SEPARATOR = ', '

export const getIngredientName = (ingredient: string) => splitIngredient(ingredient, keepUnit).name

export const getAllergenName = (t: TFunction, allergen: string) => allergenShortLabel(t, 'allergens', allergen)

export const getAllergenNames = (t: TFunction, allergens: string[]) =>
  allergens.map((allergen) => getAllergenName(t, allergen)).join(ALLERGEN_SEPARATOR)

export const isSwappableEntry = (entry: IngredientEntry, activeAllergens: string[]) =>
  !entry.allergenFlag?.substitute_applied && isAllergenActive(entry.allergenFlag, activeAllergens)

export const isAppliedEntry = (entry: IngredientEntry) =>
  !!entry.allergenFlag?.substitute_applied && !!entry.allergenFlag.original_display

const allergenSetKey = (allergens: string[]) => [...allergens].map((allergen) => allergen.toLowerCase()).sort().join('|')

const toSwapItem = (entry: IngredientEntry): SwapItem => ({
  key: entry.key,
  componentIndex: entry.componentIndex,
  ingredientIndex: entry.ingredientIndex,
  groupName: entry.groupName,
  oldIngredient: entry.ingredient,
  newIngredient: '',
  substitute: null,
})

export const buildSwapPlan = (
  target: IngredientEntry,
  entries: IngredientEntry[],
  activeAllergens: string[],
): SwapPlan => {
  const allergens = matchedAllergens(target.allergenFlag, activeAllergens)
  const allergenKey = allergenSetKey(allergens)
  const baseName = getIngredientName(target.ingredient).toLowerCase()

  const others = entries.filter(
    (entry) =>
      entry.key !== target.key &&
      isSwappableEntry(entry, activeAllergens) &&
      allergenSetKey(matchedAllergens(entry.allergenFlag, activeAllergens)) === allergenKey &&
      getIngredientName(entry.ingredient).toLowerCase() === baseName,
  )

  return {
    allergens,
    target: toSwapItem(target),
    others: others.map(toSwapItem),
    status: 'loading',
    pending: true,
  }
}

const withSubstitute = (item: SwapItem, state: SubstituteState | undefined, servingScale: number): SwapItem =>
  state?.status === 'ready'
    ? { ...item, substitute: state.substitute, newIngredient: scaleIngredientQuantity(state.substitute, servingScale) }
    : item

export const applySubstituteStates = (
  plan: SwapPlan,
  states: ReadonlyMap<string, SubstituteState>,
  servingScale: number,
): SwapPlan => {
  const usable = plan.others.filter((item) => {
    const status = states.get(item.key)?.status

    return status !== 'error' && status !== 'none'
  })

  return {
    ...plan,
    target: withSubstitute(plan.target, states.get(plan.target.key), servingScale),
    others: usable.map((item) => withSubstitute(item, states.get(item.key), servingScale)),
    status: states.get(plan.target.key)?.status ?? 'loading',
    pending: usable.some((item) => states.get(item.key)?.status !== 'ready'),
  }
}

export const getUniqueGroupNames = (items: SwapItem[], fallbackName: string) => [
  ...new Set(items.map((item) => item.groupName ?? fallbackName)),
]
