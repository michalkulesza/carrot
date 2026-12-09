import { parseServings } from '@carrot/shared/utils/servings'
import type { TFunction } from 'i18next'
import type {
  AllergenFlag,
  IngredientConversion,
  IngredientLinkKind,
  RecipeOut,
  RecipeSaveRequest,
  SaveComponent,
  ShoppingCategory,
  StatedEquivalent,
} from '@carrot/shared/types'
import { EMPTY_TAXONOMY, type RecipeTaxonomy } from '@carrot/shared/taxonomy'
import { getIngredientConversions, getVariantIngredients } from '@carrot/shared/utils/unitConversions'
import { effectiveAllergenFlag, isAllergenUnchecked, matchedAllergens, matchesActiveAllergen } from '@carrot/shared/utils/allergenKeys'
import {
  getIngredientQuantityCount,
  isValidQuantity,
  parseIngredient,
  serializeIngredient,
  type StructuredIngredient,
} from '@carrot/shared/utils/ingredientUtils'
import { scaleIngredientQuantity } from '@carrot/shared/utils/ingredientScaling'

export const RECIPES_STALE_TIME_MS = 10 * 60 * 1000
export const KEEP_AWAKE_RECIPE_TAG = 'recipe-detail'
// v2: the picker went from 5 sizes to 3, so old saved indices no longer map.
export const FONT_SIZE_STORAGE_KEY = 'recipe-font-size-index-v2'

export const FONT_SIZES = [15, 17, 20] as const
export const DEFAULT_FONT_SIZE_INDEX = 1

export const parseFontSizeIndex = (value: string | null) => {
  const index = Number(value)

  return Number.isInteger(index) && index >= 0 && index < FONT_SIZES.length ? index : DEFAULT_FONT_SIZE_INDEX
}

export const capitalizeFirst = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

export const collectMatchedAllergens = (components: SaveComponent[], activeAllergens: string[]) => {
  const matched = components.flatMap((component) =>
    (component.ingredient_flags ?? []).flatMap((flag) => [
      ...matchedAllergens(flag, activeAllergens),
      ...(flag?.linked_allergens ?? []).filter((allergen) => matchesActiveAllergen(allergen, activeAllergens)),
    ]),
  )

  return [...new Map(matched.map((allergen) => [allergen.toLowerCase(), allergen])).values()]
}

export interface EditComponent {
  name: string
  yield_note: string
  ingredients: StructuredIngredient[]
  // The qty each ingredient started with, parallel to `ingredients` ('' for rows added in this draft).
  original_qtys: string[]
  // The recipe's own metric amount per source unit for each ingredient, parallel to `ingredients` (null: none).
  stated_equivalents: (StatedEquivalent | null)[]
  shopping_list_ingredients: string[] | null
  shopping_list_categories: ShoppingCategory[]
  steps: string[]
  step_ingredient_line: (number | null)[] | null
  step_ingredient_component: (number | null)[] | null
}
export interface EditDraft {
  title: string
  servings: string
  totalTimeMinutes: string
  kcal: string
  protein: string
  fat: string
  carbs: string
  thumbnail_url: string | null
  taxonomy: RecipeTaxonomy
  components: EditComponent[]
}

export const buildEmptyDraft = (): EditDraft => ({
  title: '',
  servings: '',
  totalTimeMinutes: '',
  kcal: '',
  protein: '',
  fat: '',
  carbs: '',
  thumbnail_url: null,
  taxonomy: EMPTY_TAXONOMY,
  components: [
    {
      name: '',
      yield_note: '',
      ingredients: [{ qty: '', unit: '', name: '' }],
      original_qtys: [''],
      stated_equivalents: [null],
      shopping_list_ingredients: null,
      shopping_list_categories: ['other'],
      steps: [''],
      step_ingredient_line: null,
      step_ingredient_component: null,
    },
  ],
})

export const buildDraft = (recipe: RecipeOut): EditDraft => ({
  title: recipe.title,
  servings: recipe.servings?.toString() ?? '',
  totalTimeMinutes: recipe.total_time_minutes?.toString() ?? '',
  kcal: recipe.kcal_per_serving?.toString() ?? '',
  protein: recipe.protein_per_serving?.toString() ?? '',
  fat: recipe.fat_per_serving?.toString() ?? '',
  carbs: recipe.carbs_per_serving?.toString() ?? '',
  thumbnail_url: recipe.thumbnail_url,
  taxonomy: recipe.taxonomy,
  components: recipe.components.map((component) => {
    const shoppingListCategories = component.shopping_list_categories ?? []
    const ingredients = (component.ingredients as Array<string | StructuredIngredient>).map((raw) =>
      typeof raw === 'string' ? parseIngredient(raw) : raw,
    )

    return {
      name: component.name ?? '',
      yield_note: component.yield_note ?? '',
      ingredients,
      original_qtys: ingredients.map((ingredient) => ingredient.qty),
      stated_equivalents: ingredients.map((_, index) => component.stated_equivalents?.[index] ?? null),
      shopping_list_ingredients: component.shopping_list_ingredients ?? null,
      shopping_list_categories: ingredients.map(
        (_, index) => shoppingListCategories[index] ?? 'other'
      ),
      steps: component.steps,
      step_ingredient_line: component.step_ingredient_line ?? null,
      step_ingredient_component: component.step_ingredient_component ?? null,
    }
  }),
})

export const buildRecipeSaveRequest = (
  recipe: RecipeOut,
  overrides: Partial<RecipeSaveRequest> = {},
): RecipeSaveRequest => ({
  title: recipe.title,
  servings: recipe.servings,
  total_time_minutes: recipe.total_time_minutes,
  kcal_per_serving: recipe.kcal_per_serving,
  protein_per_serving: recipe.protein_per_serving,
  fat_per_serving: recipe.fat_per_serving,
  carbs_per_serving: recipe.carbs_per_serving,
  thumbnail_url: recipe.thumbnail_url,
  creator_handle: recipe.creator_handle,
  source_url: recipe.source_url,
  notes: recipe.notes,
  components: recipe.components,
  ...overrides,
})

const buildDraftFields = (draft: EditDraft) => ({
  title: draft.title,
  servings: parseServings(draft.servings),
  total_time_minutes: draft.totalTimeMinutes !== '' ? Number(draft.totalTimeMinutes) : null,
  kcal_per_serving: draft.kcal !== '' ? Number(draft.kcal) : null,
  protein_per_serving: draft.protein !== '' ? Number(draft.protein) : null,
  fat_per_serving: draft.fat !== '' ? Number(draft.fat) : null,
  carbs_per_serving: draft.carbs !== '' ? Number(draft.carbs) : null,
  thumbnail_url: draft.thumbnail_url || null,
})

const buildDraftComponent = (component: EditComponent) => {
  const shoppingListIngredients = component.shopping_list_ingredients
  const retainedIngredientIndexes = component.ingredients.flatMap((ingredient, index) =>
    ingredient.name ? [index] : [],
  )

  return {
    name: component.name ?? '',
    yield_note: component.yield_note ?? '',
    ingredients: retainedIngredientIndexes.map((index) => serializeIngredient(component.ingredients[index])),
    shopping_list_ingredients: shoppingListIngredients
      ? retainedIngredientIndexes.map((index) => shoppingListIngredients[index])
      : null,
    shopping_list_categories: retainedIngredientIndexes.map((index) => component.shopping_list_categories[index]),
    stated_equivalents: retainedIngredientIndexes.map((index) => component.stated_equivalents[index] ?? null),
    steps: component.steps.filter(Boolean),
    ingredient_flags: [],
    step_ingredient_line: component.step_ingredient_line,
    step_ingredient_component: component.step_ingredient_component,
  }
}

export const buildEditRecipeSaveRequest = (recipe: RecipeOut, draft: EditDraft): RecipeSaveRequest => {
  const isTaxonomyChanged = JSON.stringify(draft.taxonomy) !== JSON.stringify(recipe.taxonomy)

  return {
    ...buildDraftFields(draft),
    source_url: recipe.source_url ?? null,
    notes: recipe.notes ?? null,
    creator_handle: recipe.creator_handle ?? null,
    components: draft.components.map((component, componentIndex) => {
      const stored = recipe.components[componentIndex]

      return {
        ...buildDraftComponent(component),
        metric_ingredients: stored?.metric_ingredients ?? null,
        imperial_ingredients: stored?.imperial_ingredients ?? null,
        metric_steps: stored?.metric_steps ?? null,
        imperial_steps: stored?.imperial_steps ?? null,
        metric_ingredient_conversions: stored?.metric_ingredient_conversions ?? null,
        imperial_ingredient_conversions: stored?.imperial_ingredient_conversions ?? null,
      }
    }),
    taxonomy: isTaxonomyChanged ? draft.taxonomy : undefined,
  }
}

export const buildNewRecipeSaveRequest = (
  draft: EditDraft,
  { notes }: { notes: string | null },
): RecipeSaveRequest => ({
  ...buildDraftFields(draft),
  source_url: null,
  notes,
  creator_handle: null,
  components: draft.components.map((component) => ({
    ...buildDraftComponent(component),
    metric_ingredients: null,
    imperial_ingredients: null,
    metric_steps: null,
    imperial_steps: null,
    metric_ingredient_conversions: null,
    imperial_ingredient_conversions: null,
  })),
  taxonomy: draft.taxonomy,
})

export const getReadingMetrics = (fontSizeIndex: number) => {
  const fontSize = FONT_SIZES[fontSizeIndex]

  return {
    fontSize,
    ingredientLineHeight: Math.round(fontSize * 1.35),
    stepLineHeight: Math.round(fontSize * 1.5),
  }
}

export type ReadingMetrics = ReturnType<typeof getReadingMetrics>

export const formatCookingTime = (minutes: number | null, t: (key: string) => string) => {
  if (minutes === null) return null
  const hours = Math.floor(minutes / 60)
  const remainingMinutes = minutes % 60
  if (hours === 0) return `${minutes}${t('recipes.minutesShort')}`
  if (remainingMinutes === 0) return `${hours}${t('recipes.hoursShort')}`

  return `${hours}${t('recipes.hoursShort')}${remainingMinutes}${t('recipes.minutesShort')}`
}

export const getSourceHost = (sourceUrl: string | null) => {
  if (!sourceUrl) return null

  try {
    return new URL(sourceUrl).host.replace(/^www\./, '')
  } catch {
    return null
  }
}

export const getCheckingLines = (recipe: RecipeOut): boolean[][] | null =>
  recipe.allergen_status === 'checking'
    ? recipe.components.map((component) =>
        component.ingredients.map((_, index) => isAllergenUnchecked(component.ingredient_flags?.[index])),
      )
    : null

export interface IngredientEntry {
  key: string
  ingredient: string
  conversion: IngredientConversion | null
  shoppingListValue: string
  shoppingCategory: ShoppingCategory
  allergenFlag: AllergenFlag | null
  checking: boolean
  linkedRecipeUrl: string | null
  linkedRecipeKind: IngredientLinkKind | null
  linkedRecipeId: string | null
  linkedAllergens: string[] | null
  componentIndex: number
  ingredientIndex: number
  groupName: string | null
}

export interface UnitView {
  servingScale: number
  unitSetting: string
  showingOriginal: boolean
}

export interface IngredientGroup {
  key: string
  name: string | null
  entries: IngredientEntry[]
}

export const buildIngredientGroups = (
  components: SaveComponent[],
  mode: string,
  unitSetting: string,
  servingScale: number,
  recipeChecking: boolean,
): IngredientGroup[] =>
  components
    .map((component, componentIndex) => {
      const conversions = getIngredientConversions(component, unitSetting, mode === 'original')
      const entries = getVariantIngredients(component, mode).map((value, ingredientIndex): IngredientEntry => {
        const ingredient = scaleIngredientQuantity(value, servingScale)
        const originalValue = component.shopping_list_ingredients?.[ingredientIndex]
        const flag = component.ingredient_flags?.[ingredientIndex]

        return {
          key: `${componentIndex}-${ingredientIndex}`,
          ingredient,
          conversion: conversions[ingredientIndex] ?? null,
          shoppingListValue: servingScale === 1 && originalValue ? originalValue : ingredient,
          shoppingCategory: component.shopping_list_categories?.[ingredientIndex] ?? 'other',
          allergenFlag: effectiveAllergenFlag(flag) ?? null,
          checking: recipeChecking && isAllergenUnchecked(flag),
          linkedRecipeUrl: component.ingredient_links?.[ingredientIndex] ?? null,
          linkedRecipeKind: component.ingredient_link_kinds?.[ingredientIndex] ?? null,
          linkedRecipeId: component.linked_recipe_ids?.[ingredientIndex] ?? null,
          linkedAllergens: flag?.linked_allergens ?? null,
          componentIndex,
          ingredientIndex,
          groupName: component.name || null,
        }
      })

      return { key: `group-${componentIndex}`, name: component.name || null, entries }
    })
    .filter((group) => group.entries.length > 0)

const ROUND_ABOVE = 50

const roundLargeQuantities = (quantity: string) =>
  quantity.replace(/\d+[.,]\d+/g, (number) => {
    const value = Number(number.replace(',', '.'))

    return value > ROUND_ABOVE ? String(Math.round(value)) : number
  })

export const splitIngredient = (
  ingredient: string,
  translateUnit: (unit: string, qty: string) => string,
): { quantity: string; name: string } => {
  const trimmed = (ingredient ?? '').trim()
  const range = trimmed.match(/^(\d+(?:[.,]\d+)?\s*[–—-]\s*\d+(?:[.,]\d+)?)\s+(.+)$/)
  const rangeParsed = range ? parseIngredient(`1 ${range[2]}`) : null

  if (range && rangeParsed?.unit) {
    const rangeQuantity = roundLargeQuantities(range[1])

    return { quantity: `${rangeQuantity} ${translateUnit(rangeParsed.unit, rangeQuantity)}`, name: rangeParsed.name }
  }

  const parsed = parseIngredient(ingredient)
  const qty = roundLargeQuantities(parsed.qty)
  const unit = parsed.unit ? translateUnit(parsed.unit, qty) : ''

  return { quantity: [qty, unit].filter(Boolean).join(' '), name: parsed.name }
}

const COUNTABLE_UNITS = ['cl', 'piece', 'sprig', 'leaf', 'sheet']

export const createUnitTranslator = (t: TFunction) => (unit: string, qty: string) =>
  t(`units.${unit}`, {
    count: COUNTABLE_UNITS.includes(unit) && qty ? getIngredientQuantityCount(qty) : 1,
    defaultValue: unit,
  })

export const formatEditIngredientQuantity = (ingredient: StructuredIngredient, t: TFunction) =>
  splitIngredient(serializeIngredient(ingredient), createUnitTranslator(t)).quantity

// An amount the user typed that the validator rejects; untouched (e.g. imported) amounts are never flagged.
export const isQtyInvalidAndChanged = (qty: string, originalQty: string) =>
  qty !== originalQty && !isValidQuantity(qty)

export const hasInvalidQuantity = (draft: EditDraft | null) =>
  !!draft?.components.some((component) =>
    component.ingredients.some((ingredient, index) =>
      isQtyInvalidAndChanged(ingredient.qty, component.original_qtys[index] ?? ''),
    ),
  )

export const isIngredientEmpty = (ingredient: StructuredIngredient) =>
  !ingredient.qty.trim() && !ingredient.unit.trim() && !ingredient.name.trim()

export type NutritionField = 'totalTimeMinutes' | 'kcal' | 'protein' | 'fat' | 'carbs'

export const sanitizeNumber = (text: string) => {
  const [whole, ...decimals] = text.replace(',', '.').replace(/[^\d.]/g, '').split('.')

  return decimals.length > 0 ? `${whole}.${decimals.join('')}` : whole
}
