import { describe, expect, it } from 'vitest'
import {
  EMPTY_FILTERS,
  activeFilterCount,
  availableGroups,
  facetCounts,
  matchesFilters,
  mostRestrictiveFilter,
  normalizeTaxonomy,
  tileImageFor,
  tileRecipeFor,
  type BrowseFilterState,
  type FilterableRecipe,
} from '../../src/taxonomy'

const recipe = (
  id: string,
  taxonomy: Parameters<typeof normalizeTaxonomy>[0],
  extra: Partial<FilterableRecipe> = {}
): FilterableRecipe & { id: string } => ({
  id,
  taxonomy: normalizeTaxonomy(taxonomy),
  total_time_minutes: null,
  is_favourite: false,
  ...extra,
})

const state = (overrides: Partial<BrowseFilterState>): BrowseFilterState => ({ ...EMPTY_FILTERS, ...overrides })

const ids = (recipes: (FilterableRecipe & { id: string })[], s: BrowseFilterState) =>
  recipes.filter((r) => matchesFilters(r, s)).map((r) => r.id)

const library = [
  recipe('a', { dish_type: 'main', diet: ['vegan'], protein: ['beans-lentils'], cuisine: ['indian'] }, { total_time_minutes: 20 }),
  recipe('b', { dish_type: 'main', diet: ['vegetarian'], protein: ['eggs'], cuisine: ['french'] }, { total_time_minutes: 45 }),
  recipe('c', { dish_type: 'soup', protein: ['chicken'], cuisine: ['french'] }, { total_time_minutes: 90, is_favourite: true }),
  recipe('d', { meal: ['breakfast'], protein: ['eggs'] }),
  recipe('e', { dish_type: 'breakfast' }, { total_time_minutes: 10 }),
]

describe('matchesFilters', () => {
  it('matches everything with empty filters', () => {
    expect(ids(library, EMPTY_FILTERS)).toHaveLength(5)
  })

  it('ANDs diet', () => {
    expect(ids(library, state({ diet: new Set(['vegetarian', 'dairy-free']) }))).toEqual(['a'])
  })

  it('ORs other groups', () => {
    expect(ids(library, state({ cuisine: new Set(['indian', 'french']) }))).toEqual(['a', 'b', 'c'])
  })

  it('ANDs across groups', () => {
    expect(ids(library, state({ cuisine: new Set(['french']), protein: new Set(['chicken']) }))).toEqual(['c'])
  })

  it('treats time as cumulative and excludes null time', () => {
    expect(ids(library, state({ time: 'lte30' }))).toEqual(['a', 'e'])
    expect(ids(library, state({ time: 'lte60' }))).toEqual(['a', 'b', 'e'])
    expect(ids(library, state({ time: 'gt60' }))).toEqual(['c'])
  })

  it('breakfast tile matches dish type and meal', () => {
    expect(ids(library, state({ dishType: 'breakfast' }))).toEqual(['d', 'e'])
  })

  it('filters favourites', () => {
    expect(ids(library, state({ favourite: true }))).toEqual(['c'])
  })
})

describe('facetCounts', () => {
  it('counts additions for OR groups', () => {
    const counts = facetCounts(library, state({ cuisine: new Set(['indian']) }))
    expect(counts.cuisine.indian).toBe(1)
    expect(counts.cuisine.french).toBe(3)
  })

  it('applies other active filters', () => {
    const counts = facetCounts(library, state({ dishType: 'main' }))
    expect(counts.cuisine.french).toBe(1)
    expect(counts.protein.chicken).toBe(0)
  })

  it('narrows diet as AND', () => {
    const counts = facetCounts(library, state({ diet: new Set(['vegetarian']) }))
    expect(counts.diet['dairy-free']).toBe(1)
    expect(counts.diet.vegetarian).toBe(2)
  })

  it('single select groups count replacement ignoring the current value', () => {
    const counts = facetCounts(library, state({ dishType: 'soup', time: 'lte30' }))
    expect(counts.dishType.main).toBe(1)
    expect(counts.dishType.soup).toBe(0)
    expect(counts.time.gt60).toBe(1)
    expect(counts.time.lte30).toBe(0)
  })
})

describe('availableGroups', () => {
  it('lists groups and dish types with values', () => {
    const available = availableGroups(library)
    expect(available.groups).toContain('cuisine')
    expect(available.groups).not.toContain('method')
    expect(available.dishTypes).toEqual(['breakfast', 'main', 'soup'])
    expect(available.hasFavourites).toBe(true)
  })
})

describe('activeFilterCount', () => {
  it('counts chips plus dish type, time and favourite', () => {
    expect(activeFilterCount(state({ dishType: 'main', time: 'lte15', favourite: true, diet: new Set(['vegan', 'keto']) }))).toBe(5)
    expect(activeFilterCount(EMPTY_FILTERS)).toBe(0)
  })
})

describe('mostRestrictiveFilter', () => {
  it('returns the filter whose removal yields the most results', () => {
    const s = state({ cuisine: new Set(['indian']), dishType: 'main' })
    expect(mostRestrictiveFilter(library, s)).toEqual({ kind: 'chip', group: 'cuisine', slug: 'indian' })
  })

  it('returns null without filters', () => {
    expect(mostRestrictiveFilter(library, EMPTY_FILTERS)).toBeNull()
  })
})

describe('tileImageFor', () => {
  it('uses the newest recipe with a thumbnail', () => {
    const recipes = [
      recipe('x', { dish_type: 'soup' }, { thumbnail_url: 'old', created_at: '2024-01-01' }),
      recipe('y', { dish_type: 'soup' }, { thumbnail_url: 'new', created_at: '2025-01-01' }),
      recipe('z', { dish_type: 'soup' }, { thumbnail_url: null, created_at: '2026-01-01' }),
    ]
    expect(tileImageFor(recipes, 'soup')).toBe('new')
    expect(tileImageFor(recipes, 'salad')).toBeNull()
  })

  it('prefers the override even when it has another dish type or is older', () => {
    const recipes = [
      recipe('x', { dish_type: 'soup' }, { thumbnail_url: 'soup', created_at: '2025-01-01' }),
      recipe('y', { dish_type: 'main' }, { thumbnail_url: 'main', created_at: '2020-01-01' }),
    ]
    expect(tileImageFor(recipes, 'soup', 'y')).toBe('main')
    expect(tileRecipeFor(recipes, 'soup', 'y')?.id).toBe('y')
  })

  it('falls back to automatic when the override is missing or has no thumbnail', () => {
    const recipes = [
      recipe('x', { dish_type: 'soup' }, { thumbnail_url: 'soup' }),
      recipe('n', { dish_type: 'soup' }, { thumbnail_url: null }),
    ]
    expect(tileImageFor(recipes, 'soup', 'gone')).toBe('soup')
    expect(tileImageFor(recipes, 'soup', 'n')).toBe('soup')
    expect(tileImageFor(recipes, 'soup', null)).toBe('soup')
  })
})
