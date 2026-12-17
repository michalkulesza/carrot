import type {
  HouseholdOut,
  ImportJob,
  RecipeOut,
  UserPreferences,
} from '@carrot/shared/types'
import {
  activeFilters,
  groupLabel,
  matchesFilters,
  taxonomyLabel,
  type ActiveFilter,
  type BrowseFilterState,
  type TaxonomyGroup,
} from '@carrot/shared/taxonomy'
import { unionAllergens } from '@carrot/shared/utils/unionAllergens'

export const getActiveAllergens = (
  activeHousehold: HouseholdOut | null,
  preferences: UserPreferences | null
): string[] =>
  unionAllergens(activeHousehold?.allergens, preferences?.personal_allergens)

export const applyFavouriteOverrides = (
  recipes: RecipeOut[],
  favouriteOverrides: Map<string, boolean>
): RecipeOut[] =>
  favouriteOverrides.size === 0
    ? recipes
    : recipes.map((r) => {
        const override = favouriteOverrides.get(r.id)

        return override === undefined || override === r.is_favourite
          ? r
          : { ...r, is_favourite: override }
      })

export const filterRecipes = (
  recipes: RecipeOut[],
  filters: BrowseFilterState
): RecipeOut[] => recipes.filter((r) => matchesFilters(r, filters))

type Translate = (key: string, options?: Record<string, unknown>) => string

export const FAVOURITE_GROUP = 'favourite'

export interface FilterEntry {
  group: string
  value: string
}

export const toFilterEntry = (filter: ActiveFilter): FilterEntry => {
  if (filter.kind === 'favourite')
    return { group: FAVOURITE_GROUP, value: FAVOURITE_GROUP }
  if (filter.kind === 'chip') return { group: filter.group, value: filter.slug }

  return { group: filter.kind, value: filter.slug }
}

export const filterEntries = (filters: BrowseFilterState): FilterEntry[] =>
  activeFilters(filters).map(toFilterEntry)

/** Active filters shown as removable chips; dish type and favourites live in the chip row. */
export const chipFilterEntries = (filters: BrowseFilterState): FilterEntry[] =>
  filterEntries(filters).filter(
    (entry) => entry.group !== 'dishType' && entry.group !== FAVOURITE_GROUP
  )

export const filterValueLabel = (t: Translate, entry: FilterEntry): string =>
  entry.group === FAVOURITE_GROUP
    ? t('recipes.filterFavourites')
    : taxonomyLabel(t, entry.group as TaxonomyGroup, entry.value)

export const filterGroupLabel = (t: Translate, entry: FilterEntry): string =>
  entry.group === FAVOURITE_GROUP
    ? t('recipes.filterFavourites')
    : groupLabel(t, entry.group as TaxonomyGroup)

const USER_ACTION_FAILURE_CODES = new Set([
  'user_action_required',
  'unsupported_source',
  'unsupported_language',
  'language_undetermined',
  'no_recipe_content',
  'ambiguous_recipe',
  'unreadable_content',
  'source_blocked',
])

export const isDuplicateImportFailure = (job: ImportJob): boolean =>
  job.status === 'failed' && job.failure_code === 'duplicate_recipe'

export const importJobRequiresUserAction = (job: ImportJob): boolean =>
  job.status === 'failed' &&
  USER_ACTION_FAILURE_CODES.has(job.failure_code ?? '')

export const importJobNeedsAttention = (job: ImportJob): boolean =>
  importJobRequiresUserAction(job) || isDuplicateImportFailure(job)

export const getImportJobMessageKey = (job: ImportJob): string => {
  if (job.status === 'running') return 'importJobs.running'
  if (job.status === 'failed')
    return `importJobs.failure.${job.failure_code ?? 'unexpected'}`
  if (job.status === 'pending' && job.retry_count > 0)
    return 'importJobs.takingLonger'

  return 'importJobs.pending'
}
