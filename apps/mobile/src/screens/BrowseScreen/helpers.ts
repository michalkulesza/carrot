import { Platform } from 'react-native'
import type { TFunction } from 'i18next'
import type { RecipeOut } from '@carrot/shared/types'
import { EMPTY_FILTERS, taxonomyLabel, type ActiveFilter, type BrowseFilterState } from '@carrot/shared/taxonomy'
import { RECIPE_ROW_COMPACT_HEIGHT } from '../../components/ui'
import { DISH_SLIM_HEIGHT, DISH_TILE_HEIGHT } from '../../components/taxonomy/dishTypeMetrics'
import { screenGutter, space } from '../../theme'

export type SortMode = 'newest' | 'oldest' | 'title_asc' | 'title_desc' | 'edited_newest' | 'edited_oldest'

export type BrowseFilters = BrowseFilterState & { sort: SortMode }
export type BrowsePreset = 'recent' | 'favourites'

export const DEFAULT_FILTERS: BrowseFilters = { ...EMPTY_FILTERS, sort: 'newest' }

export const PRESET_FILTERS: Record<BrowsePreset, BrowseFilters> = {
  recent: DEFAULT_FILTERS,
  favourites: { ...DEFAULT_FILTERS, favourite: true },
}

export const isBrowsePreset = (value: unknown): value is BrowsePreset => value === 'recent' || value === 'favourites'

export const SORT_OPTIONS: { key: SortMode; labelKey: string }[] = [
  { key: 'newest', labelKey: 'recipes.sortNewest' },
  { key: 'oldest', labelKey: 'recipes.sortOldest' },
  { key: 'edited_newest', labelKey: 'recipes.sortEditedNewest' },
  { key: 'edited_oldest', labelKey: 'recipes.sortEditedOldest' },
  { key: 'title_asc', labelKey: 'recipes.sortTitleAZ' },
  { key: 'title_desc', labelKey: 'recipes.sortTitleZA' },
]

export const SEMANTIC_HEADER_HEIGHT = 38
export const SEMANTIC_LOADING_HEIGHT = 72
export const NO_RESULTS_HEIGHT = 120

export const COUNT_LINE_PAD_TOP = 16
export const COUNT_LINE_PAD_BOTTOM = 6
export const SORT_BUTTON_HEIGHT = 32
export const COUNT_LINE_HEIGHT = COUNT_LINE_PAD_TOP + SORT_BUTTON_HEIGHT + COUNT_LINE_PAD_BOTTOM

export const FILTER_PILL_HEIGHT = 36
export const TILES_PAD_TOP = 6
export const TILES_PAD_BOTTOM = 12
export const TILES_GAP = 10
export const SLIM_PAD_TOP = 4
export const SLIM_PAD_BOTTOM = 10
export const SLIM_GAP = 8
export const PILLS_GAP = 8
export const PILLS_PAD_BOTTOM = 12
export const NO_TILES_PAD_TOP = 6
export const TILES_BLOCK_HEIGHT = TILES_PAD_TOP + DISH_TILE_HEIGHT + TILES_PAD_BOTTOM
export const SLIM_BLOCK_HEIGHT = SLIM_PAD_TOP + DISH_SLIM_HEIGHT + SLIM_PAD_BOTTOM
export const FLOATING_BAR_DEAD_ZONE = 8
export const FLOATING_BAR_DURATION = 200

// iOS's automatic content inset starts the list at -inset; Android has no inset so it starts at 0.
export const getRestingOffset = (insetTop: number) => (Platform.OS === 'ios' ? -insetTop : 0)

export const getFilterHeaderHeight = (hasTiles: boolean) =>
  (hasTiles ? TILES_BLOCK_HEIGHT : NO_TILES_PAD_TOP) + FILTER_PILL_HEIGHT + PILLS_PAD_BOTTOM

export const getFloatingBarHeight = (hasTiles: boolean) =>
  (hasTiles ? SLIM_BLOCK_HEIGHT : NO_TILES_PAD_TOP) + FILTER_PILL_HEIGHT + PILLS_PAD_BOTTOM

export const GRID_COLUMNS = 2
export const GRID_COLUMN_GAP = space.md
export const GRID_ROW_GAP = 18
export const GRID_TOP_PAD = 4
export const GRID_TEXT_HEIGHT = 68

export const getGridTileSize = (windowWidth: number) =>
  Math.floor((windowWidth - screenGutter * 2 - GRID_COLUMN_GAP * (GRID_COLUMNS - 1)) / GRID_COLUMNS)

export const getGridRowHeight = (tileSize: number) => tileSize + GRID_TEXT_HEIGHT + GRID_ROW_GAP

export type BrowseListItem =
  | { type: 'recipe'; recipe: RecipeOut; showDivider: boolean }
  | { type: 'semantic-header' }
  | { type: 'semantic-loading' }
  | { type: 'no-results' }

export type RecipeIndex = {
  normalizedTitles: Map<string, string>
  createdAt: Map<string, number>
  updatedAt: Map<string, number>
}

const DIACRITICS = /[̀-ͯ]/g

export const normalizeText = (text: string) => text.toLowerCase().normalize('NFD').replace(DIACRITICS, '').trim()

export const buildRecipeIndex = (recipes: RecipeOut[]): RecipeIndex => {
  const normalizedTitles = new Map<string, string>()
  const createdAt = new Map<string, number>()
  const updatedAt = new Map<string, number>()

  for (const recipe of recipes) {
    normalizedTitles.set(recipe.id, normalizeText(recipe.title))
    createdAt.set(recipe.id, new Date(recipe.created_at).getTime())
    updatedAt.set(recipe.id, new Date(recipe.updated_at).getTime())
  }

  return { normalizedTitles, createdAt, updatedAt }
}

export const sortRecipes = (recipes: RecipeOut[], sort: SortMode, index: RecipeIndex) => {
  const created = (r: RecipeOut) => index.createdAt.get(r.id) ?? 0
  const updated = (r: RecipeOut) => index.updatedAt.get(r.id) ?? 0

  return [...recipes].sort((a, b) => {
    if (sort === 'title_asc') return a.title.localeCompare(b.title)
    if (sort === 'title_desc') return b.title.localeCompare(a.title)
    if (sort === 'oldest') return created(a) - created(b)
    if (sort === 'edited_newest') return updated(b) - updated(a)
    if (sort === 'edited_oldest') return updated(a) - updated(b)
    return created(b) - created(a)
  })
}

export const applyFavouriteOverrides = (recipes: RecipeOut[], overrides: Map<string, boolean>) => {
  if (overrides.size === 0) return recipes

  return recipes.map((recipe) => {
    const override = overrides.get(recipe.id)
    return override === undefined || override === recipe.is_favourite ? recipe : { ...recipe, is_favourite: override }
  })
}

export const getBrowseItemKey = (item: BrowseListItem) => (item.type === 'recipe' ? item.recipe.id : item.type)

const toRecipeItems = (recipes: RecipeOut[]): BrowseListItem[] =>
  recipes.map((recipe, index) => ({ type: 'recipe', recipe, showDivider: index < recipes.length - 1 }))

export const buildBrowseItems = ({
  literal,
  semantic,
  hasQuery,
  isSemanticLoading,
}: {
  literal: RecipeOut[]
  semantic: RecipeOut[]
  hasQuery: boolean
  isSemanticLoading: boolean
}): BrowseListItem[] => {
  const items: BrowseListItem[] = []

  if (hasQuery && literal.length === 0) items.push({ type: 'no-results' })
  items.push(...toRecipeItems(literal))

  if (!hasQuery) return items

  if (semantic.length > 0) {
    items.push({ type: 'semantic-header' })
    items.push(...toRecipeItems(semantic))
  } else if (isSemanticLoading) {
    items.push({ type: 'semantic-header' }, { type: 'semantic-loading' })
  }

  return items
}

const ITEM_HEIGHTS: Record<BrowseListItem['type'], number> = {
  recipe: RECIPE_ROW_COMPACT_HEIGHT,
  'semantic-header': SEMANTIC_HEADER_HEIGHT,
  'semantic-loading': SEMANTIC_LOADING_HEIGHT,
  'no-results': NO_RESULTS_HEIGHT,
}

export const buildItemLayouts = (items: BrowseListItem[], headerHeight: number) => {
  const layouts: { length: number; offset: number; index: number }[] = []
  let offset = headerHeight

  items.forEach((item, index) => {
    const length = ITEM_HEIGHTS[item.type]
    layouts.push({ length, offset, index })
    offset += length
  })

  return layouts
}

export const countChangedRecipes = (previousIds: Set<string>, items: BrowseListItem[]) => {
  const nextIds = new Set<string>()
  for (const item of items) if (item.type === 'recipe') nextIds.add(item.recipe.id)

  let changed = 0
  previousIds.forEach((id) => {
    if (!nextIds.has(id)) changed += 1
  })
  nextIds.forEach((id) => {
    if (!previousIds.has(id)) changed += 1
  })

  return changed
}

export const countPendingChanges = (liveIds: Set<string>, items: BrowseListItem[]) => {
  let renderedCount = 0
  let removed = 0
  for (const item of items) {
    if (item.type !== 'recipe') continue
    renderedCount += 1
    if (!liveIds.has(item.recipe.id)) removed += 1
  }
  const kept = renderedCount - removed
  const added = liveIds.size - kept

  return removed + added
}

export const buildGridLayouts = (rowHeight: number, headerHeight: number) => (
  _data: ArrayLike<BrowseListItem> | null | undefined,
  rowIndex: number,
) => ({ length: rowHeight, offset: headerHeight + rowHeight * rowIndex, index: rowIndex })

export const getActiveFilterLabel = (t: TFunction, filter: ActiveFilter) => {
  if (filter.kind === 'favourite') return t('recipes.filterFavourites')
  if (filter.kind === 'chip') return taxonomyLabel(t, filter.group, filter.slug)

  return taxonomyLabel(t, filter.kind, filter.slug)
}

export const getActiveFilterKey = (filter: ActiveFilter) =>
  filter.kind === 'favourite' ? 'favourite' : filter.kind === 'chip' ? `${filter.group}:${filter.slug}` : `${filter.kind}:${filter.slug}`

export const mapScrollDistanceBetweenViews = ({
  distance,
  headerSpace,
  from,
  listRowHeight,
  gridRowHeight,
}: {
  distance: number
  headerSpace: number
  from: 'list' | 'grid'
  listRowHeight: number
  gridRowHeight: number
}) => {
  const contentDistance = distance - headerSpace
  if (contentDistance <= 0) return distance

  if (from === 'list') {
    const firstIndex = Math.floor(contentDistance / listRowHeight)

    return headerSpace + Math.floor(firstIndex / GRID_COLUMNS) * gridRowHeight
  }

  const firstRow = Math.floor(contentDistance / gridRowHeight)

  return headerSpace + firstRow * GRID_COLUMNS * listRowHeight
}
