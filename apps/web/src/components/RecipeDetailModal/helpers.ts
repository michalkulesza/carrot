import type { RecipeTaxonomy } from '@carrot/shared/taxonomy'
import { parseServings } from '@carrot/shared/utils/servings'
import type {
  IngredientConversion,
  RecipeOut,
  RecipeSaveRequest,
  SaveComponent,
} from '@carrot/shared/types'
import { displayIngredientWithLocalizedUnit as formatIngredientWithLocalizedUnit } from '@carrot/shared/utils/ingredientUtils'
import { scaleIngredientQuantity } from '@carrot/shared/utils/ingredientScaling'
import {
  getIngredientConversions,
  getVariantIngredients,
  resolveUnitMode,
} from '@carrot/shared/utils/unitConversions'
import { formatIngredientParts } from '../../utils/ingredientDisplay'
import { UNITS } from '../../api/client'
import { flagAllergens } from '@carrot/shared/utils/allergenKeys'
import { resolveStepAnchors } from '@carrot/shared/utils/stepAnchors'

export const TEXT_SIZE_CLASSES = [
  'text-sm',
  'text-body',
  'text-subtitle',
  'text-title',
  'text-display',
] as const

export const INTERNAL_COMPONENT_NAMES = new Set([
  'main',
  'ingredient_list',
  'step_list',
  'instruction_section',
  'main_steps',
  'main_dish',
  'section',
  'instructions',
  'steps',
])

export type Mode = 'view' | 'editing' | 'confirming'

export const getHeaderBg = (mode: Mode): string => {
  if (mode === 'editing') return 'bg-allergen transition-colors duration-200'
  if (mode === 'confirming')
    return 'bg-danger-tint transition-colors duration-200'

  return 'transition-colors duration-200'
}

// Recipe-level allergen badges are derived from the per-ingredient flags
// Computed against the selected personal and household allergens.
export const getRecipeAllergens = (recipe: RecipeOut): string[] => {
  const seen = new Set<string>()
  const allergens: string[] = []
  for (const component of recipe.components as SaveComponent[]) {
    for (const flag of component.ingredient_flags ?? []) {
      for (const allergen of flagAllergens(flag)) {
        const key = allergen.toLowerCase()
        if (seen.has(key)) continue
        seen.add(key)
        allergens.push(allergen)
      }
    }
  }

  return allergens
}

export interface EditState {
  title: string
  servings: string
  totalTimeMinutes: string
  kcal: string
  protein: string
  fat: string
  carbs: string
  thumbnail_url: string | null
  components: SaveComponent[]
}

export const toEditState = (r: RecipeOut): EditState => {
  return {
    title: r.title,
    servings: r.servings?.toString() ?? '',
    totalTimeMinutes: r.total_time_minutes?.toString() ?? '',
    kcal: r.kcal_per_serving?.toString() ?? '',
    protein: r.protein_per_serving?.toString() ?? '',
    fat: r.fat_per_serving?.toString() ?? '',
    carbs: r.carbs_per_serving?.toString() ?? '',
    thumbnail_url: r.thumbnail_url,
    components: (r.components as SaveComponent[]).map((c) => ({
      ...c,
      ingredients: [...c.ingredients],
      steps: [...c.steps],
      ingredient_flags: c.ingredient_flags
        ? [...c.ingredient_flags]
        : undefined,
    })),
  }
}

export interface StructuredIngredient {
  qty: string
  unit: string
  name: string
}

export const parseIngredient = (s: string): StructuredIngredient => {
  const trimmed = typeof s === 'string' ? s.trim() : ''
  if (!trimmed) return { qty: '', unit: '', name: '' }
  const parts = trimmed.split(/\s+/)
  let idx = 0
  let qty = ''
  const qtyPart = parts[idx]
  if (qtyPart && /^[\d¼½¾⅓⅔⅛⅜⅝⅞.,/]+$/.test(qtyPart)) {
    qty = qtyPart
    idx++
    const fractionPart = parts[idx]
    if (
      /^\d+(?:[.,]\d+)?$/.test(qty) &&
      fractionPart &&
      /^(?:\d+[/⁄]\d+|[¼½¾⅓⅔⅛⅜⅝⅞])$/.test(fractionPart)
    ) {
      qty += ` ${fractionPart}`
      idx++
    }
  }
  let unit = ''
  const unitPart = parts[idx]
  if (
    unitPart &&
    (UNITS as readonly string[]).includes(unitPart.toLowerCase())
  ) {
    unit = unitPart.toLowerCase()
    idx++
  }

  return { qty, unit, name: parts.slice(idx).join(' ') }
}

export const serializeIngredient = (ing: StructuredIngredient): string => {
  return [ing.qty, ing.unit, ing.name].filter(Boolean).join(' ')
}

export const displayIngredient = (s: string): string => {
  const parsed = parseIngredient(s)
  if (!parsed.unit)
    return typeof s === 'string' ? s : serializeIngredient(parsed)

  return serializeIngredient(parsed)
}

export const displayIngredientWithLocalizedUnit = (
  s: string,
  translateUnit: (unit: string, qty: string) => string
): string => formatIngredientWithLocalizedUnit(s, translateUnit)

export const getScaledIngredientValues = (
  component: SaveComponent,
  mode: string,
  servingScale: number
): string[] =>
  getVariantIngredients(component, mode).map((ingredient) =>
    scaleIngredientQuantity(ingredient, servingScale)
  )

export const CONVERSION_BOX_CLASS =
  'inline-flex items-center gap-0.5 rounded-md bg-action-tint px-1.5 py-px font-semibold tabular-nums text-ink ring-1 ring-inset ring-action/40'

export const CONVERSION_APPROX_CLASS = 'text-action-ink'

export const getConversionAt = (
  component: SaveComponent,
  setting: string,
  ingredientIndex: number
): IngredientConversion | null =>
  getIngredientConversions(component, setting)[ingredientIndex] ?? null

export const getShoppingListIngredient = (
  component: SaveComponent,
  ingredientIndex: number,
  unitSystem: string,
  servingScale: number
): string => {
  const ingredients = getVariantIngredients(component, unitSystem)
  const scaledIngredient = scaleIngredientQuantity(
    ingredients[ingredientIndex] ??
      component.ingredients[ingredientIndex] ??
      '',
    servingScale
  )
  const originalShoppingListValue =
    component.shopping_list_ingredients?.[ingredientIndex]

  return servingScale === 1 && originalShoppingListValue
    ? originalShoppingListValue
    : scaledIngredient
}

interface RecipeUpdateFromRecipeOverrides {
  components: SaveComponent[]
  notes: string | null
}

export const buildRecipeUpdateFromRecipe = (
  recipe: RecipeOut,
  overrides: RecipeUpdateFromRecipeOverrides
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
  notes: overrides.notes,
  components: overrides.components,
})

export const buildRecipeUpdateFromDraft = (
  draft: EditState,
  recipe: RecipeOut,
  notes: string,
  taxonomy: RecipeTaxonomy
): RecipeSaveRequest => ({
  title: draft.title,
  servings: parseServings(draft.servings),
  total_time_minutes:
    draft.totalTimeMinutes !== '' ? Number(draft.totalTimeMinutes) : null,
  kcal_per_serving: draft.kcal !== '' ? Number(draft.kcal) : null,
  protein_per_serving: draft.protein !== '' ? Number(draft.protein) : null,
  fat_per_serving: draft.fat !== '' ? Number(draft.fat) : null,
  carbs_per_serving: draft.carbs !== '' ? Number(draft.carbs) : null,
  thumbnail_url: draft.thumbnail_url,
  creator_handle: recipe.creator_handle,
  source_url: recipe.source_url,
  notes: notes.trim() || null,
  components: draft.components,
  taxonomy:
    JSON.stringify(taxonomy) === JSON.stringify(recipe.taxonomy)
      ? undefined
      : taxonomy,
})

export const RAIL_VISIBLE_STORAGE_KEY = 'cook-mode-ingredient-rail'

export interface RailRow {
  key: string
  kind: 'header' | 'ingredient'
  text: string
  amount: string
  name: string
  conversion: IngredientConversion | null
}

export const showRailComponentHeaders = (
  components: SaveComponent[]
): boolean => components.length > 1

export const buildIngredientRailRows = (
  components: SaveComponent[],
  unitSystem: string,
  showOriginal: boolean,
  servingScale: number,
  translateUnit: (unit: string, qty: string) => string
): RailRow[] => {
  const showHeaders = showRailComponentHeaders(components)
  const mode = resolveUnitMode(unitSystem, showOriginal)
  const rows: RailRow[] = []
  components.forEach((component, componentIndex) => {
    if (showHeaders) {
      rows.push({
        key: `h${componentIndex}`,
        kind: 'header',
        text: component.name ?? '',
        amount: '',
        name: '',
        conversion: null,
      })
    }
    getScaledIngredientValues(component, mode, servingScale).forEach(
      (ingredient, ingredientIndex) => {
        const { amount, name } = formatIngredientParts(
          ingredient,
          translateUnit
        )
        rows.push({
          key: `${componentIndex}-${ingredientIndex}`,
          kind: 'ingredient',
          text: displayIngredientWithLocalizedUnit(ingredient, translateUnit),
          amount,
          name,
          conversion: getConversionAt(component, unitSystem, ingredientIndex),
        })
      }
    )
  })

  return rows
}

export const railFlatIndex = (
  components: SaveComponent[],
  showHeaders: boolean,
  componentIndex: number,
  ingredientIndex: number
): number => {
  let rows = 0
  for (let i = 0; i < componentIndex; i++) {
    rows += (showHeaders ? 1 : 0) + (components[i]?.ingredients.length ?? 0)
  }

  return rows + (showHeaders ? 1 : 0) + ingredientIndex
}

export const resolveRailTargets = (components: SaveComponent[]): number[] => {
  const showHeaders = showRailComponentHeaders(components)

  return resolveStepAnchors(components).map((anchor) =>
    anchor
      ? railFlatIndex(
          components,
          showHeaders,
          anchor.componentIndex,
          anchor.ingredientIndex
        )
      : 0
  )
}

/** Smooth scrolling unless the user asked for reduced motion. */
export const scrollBehavior = (): ScrollBehavior =>
  typeof window !== 'undefined' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ? 'auto'
    : 'smooth'
