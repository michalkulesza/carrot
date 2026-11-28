import { useCallback, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { toast } from '@heroui/react'
import type { ImportJob, RecipeOut } from '@carrot/shared/types'
import PageHeader from '../../components/PageHeader'
import NextMealCard from '../../components/NextMealCard'
import RecipesTable from '../../components/RecipesTable'
import { deleteRecipe } from '../../api/client'
import { useHousehold } from '../../context/HouseholdContext'
import { useSemanticRecipeSearch } from '@carrot/shared/hooks/useRecipes'
import { analytics, trackGroupValueChange } from '@carrot/shared/analytics'
import {
  useEmptyStateTracking,
  useSearchTracking,
} from '@carrot/shared/hooks/useBrowseTracking'
import {
  activeFilterCount,
  availableGroups,
  EMPTY_FILTERS,
  selectedSlugsFor,
  toggleFilterValue,
  type TaxonomyGroup,
} from '@carrot/shared/taxonomy'
import RecipeSearchInput from './RecipeSearchInput'
import SearchOverlay from './SearchOverlay'
import FilterBar from './FilterBar'
import RecipeCard from './RecipeCard'
import RecipesLoadingSkeleton from './RecipesLoadingSkeleton'
import NoRecipesEmptyState from './NoRecipesEmptyState'
import NoMatchingRecipesEmptyState from './NoMatchingRecipesEmptyState'
import DeleteRecipeModal from './DeleteRecipeModal'
import ImportJobCards from './ImportJobCards'
import { useFavouriteOverrides } from './useFavouriteOverrides'
import { useRouteNavigation } from '../../routing/RouteNavigationContext'
import { parseRecipeFilters, recipeFiltersPath } from '../../routing/routeState'
import {
  applyFavouriteOverrides,
  filterAndSortRecipes,
  searchIngredientMatches,
  searchTitleMatches,
} from './helpers'

interface RecipesPageProps {
  recipes: RecipeOut[]
  loading: boolean
  onRecipeUpdated: (r: RecipeOut) => void
  onRecipeDeleted: (id: string) => void
  importJobs: ImportJob[]
  onRetryImportJob: (jobId: string) => Promise<unknown>
  onImportAnywayImportJob: (jobId: string) => Promise<unknown>
  onDismissImportJob: (jobId: string) => Promise<unknown>
  onContinueImportManually: (sourceUrl: string | null) => void
  onAddRecipe: () => void
}

const RecipesPage = ({
  recipes,
  loading,
  onRecipeUpdated,
  onRecipeDeleted,
  importJobs,
  onRetryImportJob,
  onImportAnywayImportJob,
  onDismissImportJob,
  onContinueImportManually,
  onAddRecipe,
}: RecipesPageProps) => {
  const { activeHouseholdId } = useHousehold()
  const { t } = useTranslation()
  const location = useLocation()
  const navigate = useNavigate()
  const { openRecipe } = useRouteNavigation()
  const filters = useMemo(
    () => parseRecipeFilters(new URLSearchParams(location.search)),
    [location.search]
  )
  const hasActiveFilters = activeFilterCount(filters) > 0
  const searchQuery = filters.q
  const [deleteTarget, setDeleteTarget] = useState<RecipeOut | null>(null)
  const [deleting, setDeleting] = useState(false)

  const { favouriteOverrides, handleToggleFavourite } =
    useFavouriteOverrides(onRecipeUpdated)

  const recipesWithOverrides = useMemo(
    () => applyFavouriteOverrides(recipes, favouriteOverrides),
    [recipes, favouriteOverrides]
  )
  const displayed = filterAndSortRecipes(recipesWithOverrides, filters)
  const filterGroups = useMemo(() => availableGroups(recipes).groups, [recipes])

  const query = searchQuery.trim().toLowerCase()
  const { semanticRecipes, isSemanticLoading } = useSemanticRecipeSearch(
    searchQuery,
    activeHouseholdId ?? 'personal'
  )
  const showImportJobs = !query && !hasActiveFilters
  const titleMatches = searchTitleMatches(recipes, query)
  const rawIngredientMatches = searchIngredientMatches(recipes, query)
  const titleMatchIds = new Set(titleMatches.map((recipe) => recipe.id))
  const ingredientMatches = rawIngredientMatches.filter(
    ({ recipe }) => !titleMatchIds.has(recipe.id)
  )
  const literalIds = new Set([
    ...titleMatchIds,
    ...ingredientMatches.map(({ recipe }) => recipe.id),
  ])
  const semanticMatches = semanticRecipes.filter(
    (recipe) => !literalIds.has(recipe.id)
  )

  useSearchTracking({
    query: searchQuery,
    isLoading: isSemanticLoading,
    literalCount: titleMatches.length + ingredientMatches.length,
    semanticCount: semanticMatches.length,
  })
  useEmptyStateTracking(
    hasActiveFilters && !query && !loading && displayed.length === 0,
    filters
  )

  const updateFilters = useCallback(
    (next: typeof filters) => {
      navigate(recipeFiltersPath(location, next), { replace: true })
    },
    [location, navigate]
  )
  const openView = useCallback(
    (recipe: RecipeOut) => openRecipe(recipe.id),
    [openRecipe]
  )
  const openEdit = useCallback(
    (recipe: RecipeOut) => openRecipe(recipe.id, { editing: true }),
    [openRecipe]
  )

  const handleSelectSearchResult = useCallback(
    (recipe: RecipeOut) => {
      updateFilters({ ...filters, q: '' })
      openView(recipe)
    },
    [filters, openView, updateFilters]
  )

  const countResults = useCallback(
    (next: typeof filters) =>
      filterAndSortRecipes(recipesWithOverrides, next).length,
    [recipesWithOverrides]
  )

  const clearFiltersFrom = useCallback(
    (source: 'count_line' | 'empty_state') => {
      const before = activeFilterCount(filters)
      updateFilters({ ...EMPTY_FILTERS, q: filters.q })
      if (before > 0) {
        analytics.track('browse_filters_cleared', {
          active_filter_count: before,
          source,
        })
      }
    },
    [filters, updateFilters]
  )

  const handleClearFilters = useCallback(
    () => clearFiltersFrom('count_line'),
    [clearFiltersFrom]
  )
  const handleClearFiltersFromEmptyState = useCallback(
    () => clearFiltersFrom('empty_state'),
    [clearFiltersFrom]
  )

  const handleToggleFilterFavourites = useCallback(() => {
    const next = { ...filters, favourite: !filters.favourite }
    updateFilters(next)
    analytics.track('browse_favourites_toggled', {
      selected: next.favourite,
      result_count: countResults(next),
    })
  }, [filters, updateFilters, countResults])

  const handleToggleGroupValue = useCallback(
    (group: TaxonomyGroup, slug: string) => {
      const selected = !selectedSlugsFor(filters, group).includes(slug)
      const next = toggleFilterValue(filters, group, slug)
      updateFilters(next)
      trackGroupValueChange({
        group,
        slug,
        selected,
        resultCount: countResults(next),
      })
    },
    [filters, updateFilters, countResults]
  )

  const confirmDelete = useCallback(async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await deleteRecipe(deleteTarget.id)
      toast.danger(t('recipes.recipeDeleted'), { timeout: 3000 })
      onRecipeDeleted(deleteTarget.id)
      setDeleteTarget(null)
    } catch {
      toast.danger(t('recipes.failedToDelete'), { timeout: 3000 })
    } finally {
      setDeleting(false)
    }
  }, [deleteTarget, onRecipeDeleted, t])

  const searchOverlay = query ? (
    <SearchOverlay
      titleMatches={titleMatches}
      ingredientMatches={ingredientMatches}
      semanticMatches={semanticMatches}
      isSemanticLoading={isSemanticLoading}
      onSelectRecipe={handleSelectSearchResult}
    />
  ) : null
  const searchInput = (
    <RecipeSearchInput
      searchQuery={searchQuery}
      isSemanticLoading={isSemanticLoading}
      searchOverlay={searchOverlay}
      onSearchQueryChange={(q) => updateFilters({ ...filters, q })}
    />
  )

  return (
    <div className="md:flex md:h-[calc(100dvh-1rem)] md:min-h-0 md:min-w-0 md:flex-col md:overflow-hidden">
      <PageHeader title={t('nav.recipes')} searchSlot={searchInput} />

      <div className="md:hidden px-4 mt-3">{searchInput}</div>

      <div className="md:flex md:min-h-0 md:min-w-0 md:flex-1 md:flex-col">
        <div className="md:hidden px-4 mt-3">
          <NextMealCard />
        </div>

        <FilterBar
          groups={filterGroups}
          filters={filters}
          onToggleFilterFavourites={handleToggleFilterFavourites}
          onToggleGroupValue={handleToggleGroupValue}
          shownCount={displayed.length}
          totalCount={recipes.length}
          onClearAll={handleClearFilters}
        />

        {showImportJobs && (
          <ImportJobCards
            jobs={importJobs}
            onRetry={onRetryImportJob}
            onImportAnyway={onImportAnywayImportJob}
            onOpenRecipe={openRecipe}
            onDismiss={onDismissImportJob}
            onContinueManually={onContinueImportManually}
          />
        )}

        {loading ? (
          <RecipesLoadingSkeleton />
        ) : displayed.length === 0 && recipes.length === 0 ? (
          <NoRecipesEmptyState onAddRecipe={onAddRecipe} />
        ) : displayed.length === 0 ? (
          <NoMatchingRecipesEmptyState
            filterFavourites={filters.favourite}
            filterTag={activeFilterCount({ ...filters, favourite: false }) > 0}
            onClearFilters={handleClearFiltersFromEmptyState}
          />
        ) : (
          <>
            <div className="md:hidden flex flex-col gap-3 px-4 mt-4">
              {displayed.map((r) => (
                <RecipeCard
                  key={r.id}
                  recipe={r}
                  onView={() => openView(r)}
                  onEdit={() => openEdit(r)}
                  onDelete={() => setDeleteTarget(r)}
                  onToggleTag={handleToggleGroupValue}
                  onToggleFavourite={() => handleToggleFavourite(r)}
                />
              ))}
            </div>

            <div className="hidden md:min-h-0 md:min-w-0 md:flex-1 md:overflow-hidden md:flex">
              <RecipesTable
                recipes={displayed}
                showAddedBy={!!activeHouseholdId}
                onView={openView}
                onEdit={openEdit}
                onDelete={(r) => setDeleteTarget(r)}
                onToggleFavourite={handleToggleFavourite}
              />
            </div>
          </>
        )}
      </div>

      <DeleteRecipeModal
        deleteTarget={deleteTarget}
        deleting={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
      />
    </div>
  )
}

export default RecipesPage
