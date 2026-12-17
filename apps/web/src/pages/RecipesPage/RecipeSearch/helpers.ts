import type { MouseEvent } from 'react'
import type { RecipeOut } from '@carrot/shared/types'
import { taxonomyLabel } from '@carrot/shared/taxonomy'
import { foldForSearch } from '@carrot/shared/utils/searchFold'

export const SECTION_HEADER_CLASS =
  'flex items-center gap-2 px-2.5 pt-1.5 pb-1 text-label font-extrabold tracking-caps uppercase text-ink-tertiary'

type SearchResultKind = 'match' | 'carrot_ai'

export interface SearchResult {
  recipe: RecipeOut
  kind: SearchResultKind
  position: number
  matchedIngredient?: string
}

export interface TitlePart {
  text: string
  highlighted: boolean
}

type Translate = (key: string, options?: Record<string, unknown>) => string

const normalizeQuery = (query: string): string =>
  query.trim().replace(/\s+/g, ' ').toLocaleLowerCase()

const escapeRegExp = (value: string): string =>
  value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

export const highlightTitle = (title: string, query: string): TitlePart[] => {
  const words = normalizeQuery(query)
    .split(' ')
    .filter(Boolean)
    .sort((a, b) => b.length - a.length)
    .map(escapeRegExp)
  if (words.length === 0) return [{ text: title, highlighted: false }]

  const pattern = new RegExp(`(${words.join('|')})`, 'gi')

  return title
    .split(pattern)
    .map((text, index) => ({ text, highlighted: index % 2 === 1 }))
    .filter((part) => part.text.length > 0)
}

/** Which parts of the results panel show: the listbox only exists while there is something to pick. */
export const getSearchPanelState = (
  matchCount: number,
  aiMatchCount: number,
  isAiEnabled: boolean,
  isAiLoading: boolean
) => {
  const showAiSection = isAiEnabled && (isAiLoading || aiMatchCount > 0)

  return {
    showAiSection,
    hasListbox: matchCount > 0 || showAiSection,
    isEmpty: matchCount === 0 && !showAiSection,
  }
}

export const keepInputFocus = (e: MouseEvent) => e.preventDefault()

export const buildMetaLine = (
  { recipe, matchedIngredient }: SearchResult,
  t: Translate,
  showAddedBy: boolean
): string => {
  const meal = recipe.taxonomy.meal[0]
  const parts = [
    recipe.total_time_minutes
      ? t('recipes.durationMin', { count: recipe.total_time_minutes })
      : null,
    meal ? taxonomyLabel(t, 'meal', meal) : null,
    showAddedBy ? recipe.added_by : null,
    matchedIngredient,
  ]

  return parts.filter(Boolean).join(' · ')
}

const findMatchedIngredient = (
  recipe: RecipeOut,
  query: string
): string | undefined => {
  for (const component of recipe.components) {
    const match = component.ingredients.find((ing) =>
      foldForSearch(ing).includes(query)
    )
    if (match) return match
  }

  return undefined
}

export const buildSearchResults = (
  recipes: RecipeOut[],
  query: string,
  semanticRecipes: RecipeOut[]
): { matches: SearchResult[]; aiMatches: SearchResult[] } => {
  if (!query) return { matches: [], aiMatches: [] }

  const titleMatches = recipes.filter((r) =>
    foldForSearch(r.title).includes(query)
  )
  const titleMatchIds = new Set(titleMatches.map((r) => r.id))
  const ingredientMatches = recipes.flatMap((recipe) => {
    if (titleMatchIds.has(recipe.id)) return []
    const matchedIngredient = findMatchedIngredient(recipe, query)

    return matchedIngredient ? [{ recipe, matchedIngredient }] : []
  })

  const matches: SearchResult[] = [
    ...titleMatches.map((recipe) => ({ recipe })),
    ...ingredientMatches,
  ].map((match, index) => ({ ...match, kind: 'match', position: index + 1 }))

  const matchIds = new Set(matches.map(({ recipe }) => recipe.id))
  const aiMatches: SearchResult[] = semanticRecipes
    .filter((recipe) => !matchIds.has(recipe.id))
    .map((recipe, index) => ({
      recipe,
      kind: 'carrot_ai',
      position: index + 1,
    }))

  return { matches, aiMatches }
}
