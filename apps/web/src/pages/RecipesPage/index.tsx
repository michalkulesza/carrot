import { useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@heroui/react'
import type { RecipeOut } from '@carrot/shared/types'
import PageHeader from '../../components/PageHeader'
import NextMealCard from '../../components/NextMealCard'
import RecipesTable from '../../components/RecipesTable'
import { deleteRecipe } from '../../api/client'
import { useHousehold } from '../../context/HouseholdContext'
import { analytics } from '@carrot/shared/analytics'
import { useEmptyStateTracking } from '@carrot/shared/hooks/useBrowseTracking'
import { availableGroups, type SortKey } from '@carrot/shared/taxonomy'
import RecipeSearch from './RecipeSearch'
import { useRecipeSearch } from './RecipeSearch/useRecipeSearch'
import type { SearchResult } from './RecipeSearch/helpers'
import FilterBar from './FilterBar'
import RecipesHeader from './RecipesHeader'
import DishTypeChips from './DishTypeChips'
import ActiveFilterStrip from './ActiveFilterStrip'
import SortFilterCard from './SortFilterCard'
import RecipeCard from './RecipeCard'
import RecipesLoadingSkeleton from './RecipesLoadingSkeleton'
import NoRecipesEmptyState from './NoRecipesEmptyState'
import NoMatchingRecipesEmptyState from './NoMatchingRecipesEmptyState'
import DeleteRecipeModal from './DeleteRecipeModal'
import { useFavouriteOverrides } from './useFavouriteOverrides'
import { useRecipeBrowseState } from './useRecipeBrowseState'
import { useRouteNavigation } from '../../routing/RouteNavigationContext'
import {
  applyFavouriteOverrides,
  filterValueLabel,
  filterEntries,
} from './helpers'

interface RecipesPageProps {
  recipes: RecipeOut[]
  loading: boolean
  onRecipeUpdated: (r: RecipeOut) => void
  onRecipeDeleted: (id: string) => void
  onAddRecipe: () => void
}

const RecipesPage = ({
  recipes,
  loading,
  onRecipeUpdated,
  onRecipeDeleted,
  onAddRecipe,
}: RecipesPageProps) => {
  const { activeHouseholdId } = useHousehold()
  const { t } = useTranslation()
  const { openRecipe } = useRouteNavigation()
  const [deleteTarget, setDeleteTarget] = useState<RecipeOut | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [sortFilterOpen, setSortFilterOpen] = useState(false)
  const [searchFocusRequest, setSearchFocusRequest] = useState(0)

  const { favouriteOverrides, handleToggleFavourite } =
    useFavouriteOverrides(onRecipeUpdated)

  const recipesWithOverrides = useMemo(
    () => applyFavouriteOverrides(recipes, favouriteOverrides),
    [recipes, favouriteOverrides]
  )
  const browse = useRecipeBrowseState(recipesWithOverrides)
  const {
    filters,
    view,
    visibleRecipes: displayed,
    lastAddedFilter,
    activeFilterCount,
  } = browse
  const searchQuery = filters.q
  const filterGroups = useMemo(() => availableGroups(recipes).groups, [recipes])
  const dishTypes = useMemo(() => availableGroups(recipes).dishTypes, [recipes])

  const search = useRecipeSearch(
    recipes,
    searchQuery,
    activeHouseholdId ?? 'personal'
  )

  useEmptyStateTracking(
    activeFilterCount > 0 &&
      !searchQuery.trim() &&
      !loading &&
      displayed.length === 0,
    filters
  )

  const openView = useCallback(
    (recipe: RecipeOut) => openRecipe(recipe.id),
    [openRecipe]
  )
  const openEdit = useCallback(
    (recipe: RecipeOut) => openRecipe(recipe.id, { editing: true }),
    [openRecipe]
  )

  const { setQuery } = browse
  const handleSelectSearchResult = useCallback(
    ({ recipe, kind, position }: SearchResult) => {
      setQuery('')
      openView(recipe)
      analytics.track('search_result_opened', { kind, position })
    },
    [openView, setQuery]
  )

  const { removeFilter, clearAll } = browse
  const handleClearFromStrip = useCallback(
    () => clearAll('chip_row'),
    [clearAll]
  )
  const handleClearFromCard = useCallback(
    () => clearAll('filter_card'),
    [clearAll]
  )
  const handleRemoveLast = useCallback(() => {
    if (lastAddedFilter)
      removeFilter(lastAddedFilter.group, lastAddedFilter.value)
  }, [lastAddedFilter, removeFilter])

  // Runs a Carrot AI search using the active filters' labels as the query words.
  const handleAskAi = useCallback(() => {
    const words = filterEntries(filters)
      .map((entry) => filterValueLabel(t, entry))
      .join(' ')
    setQuery(words)
    setSearchFocusRequest((n) => n + 1)
  }, [filters, setQuery, t])

  const { setSort } = browse
  const handleHeaderSort = useCallback(
    (key: SortKey) => setSort(key, 'table_header'),
    [setSort]
  )

  const handleOpenSortFilter = useCallback(() => setSortFilterOpen(true), [])
  const handleCloseSortFilter = useCallback(() => setSortFilterOpen(false), [])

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

  const searchInput = (
    <RecipeSearch
      search={search}
      recipeCount={recipes.length}
      searchQuery={searchQuery}
      showAddedBy={!!activeHouseholdId}
      onSearchQueryChange={setQuery}
      onSelectResult={handleSelectSearchResult}
      focusRequest={searchFocusRequest}
    />
  )

  return (
    <div className="md:flex md:h-[calc(100dvh-1rem)] md:min-h-0 md:min-w-0 md:flex-col md:overflow-hidden">
      <div className="contents md:hidden">
        <PageHeader title={t('nav.recipes')} />
      </div>
      <RecipesHeader
        totalCount={recipes.length}
        searchSlot={searchInput}
        badgeCount={browse.sortFilterBadgeCount}
        view={view}
        onViewChange={browse.setView}
        onOpenSortFilter={handleOpenSortFilter}
        onAddRecipe={onAddRecipe}
      />

      <div className="md:hidden px-4 mt-3">{searchInput}</div>

      <div className="md:flex md:min-h-0 md:min-w-0 md:flex-1 md:flex-col">
        <div className="md:hidden px-4 mt-3">
          <NextMealCard />
        </div>

        <div className="md:hidden">
          <FilterBar
            groups={filterGroups}
            filters={filters}
            onToggleFilterFavourites={browse.toggleFavourite}
            onToggleGroupValue={browse.toggleFilter}
          />
        </div>

        <DishTypeChips
          dishTypes={dishTypes}
          selectedDishType={filters.dishType}
          favourite={filters.favourite}
          onSelectAll={browse.clearDishTypeAndFavourites}
          onToggleFavourite={browse.toggleFavourite}
          onToggleDishType={(dishType) =>
            browse.toggleFilter('dishType', dishType)
          }
        />
        {activeFilterCount > 0 && (
          <ActiveFilterStrip
            filters={filters}
            shownCount={displayed.length}
            totalCount={recipes.length}
            onRemove={removeFilter}
            onClearAll={handleClearFromStrip}
          />
        )}

        {loading ? (
          <RecipesLoadingSkeleton view={view} />
        ) : displayed.length === 0 && recipes.length === 0 ? (
          <NoRecipesEmptyState onAddRecipe={onAddRecipe} />
        ) : displayed.length === 0 ? (
          <NoMatchingRecipesEmptyState
            activeFilterCount={activeFilterCount}
            lastFilter={lastAddedFilter}
            resultCountAfterRemove={browse.resultCountAfterRemoveLast}
            onRemoveLast={handleRemoveLast}
            onAskAi={handleAskAi}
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
                  onToggleTag={browse.toggleFilter}
                  onToggleFavourite={() => handleToggleFavourite(r)}
                />
              ))}
            </div>

            {view === 'grid' ? (
              <div className="hidden md:grid md:min-h-0 md:flex-1 md:grid-cols-[repeat(auto-fill,minmax(300px,1fr))] md:content-start md:gap-4 md:overflow-y-auto md:px-6 md:pb-6">
                {displayed.map((r) => (
                  <RecipeCard
                    key={r.id}
                    recipe={r}
                    onView={() => openView(r)}
                    onEdit={() => openEdit(r)}
                    onDelete={() => setDeleteTarget(r)}
                    onToggleTag={browse.toggleFilter}
                    onToggleFavourite={() => handleToggleFavourite(r)}
                  />
                ))}
              </div>
            ) : (
              <div className="hidden md:min-h-0 md:min-w-0 md:flex-1 md:overflow-hidden md:flex">
                <RecipesTable
                  recipes={displayed}
                  sortKey={browse.sort}
                  sortDir={browse.direction}
                  onSortChange={handleHeaderSort}
                  onRowClick={openView}
                  onView={openView}
                  onEdit={openEdit}
                  onDelete={(r) => setDeleteTarget(r)}
                  onToggleFavourite={handleToggleFavourite}
                />
              </div>
            )}
          </>
        )}
      </div>

      <SortFilterCard
        isOpen={sortFilterOpen}
        recipes={recipesWithOverrides}
        filters={filters}
        activeFilterCount={activeFilterCount}
        shownCount={displayed.length}
        sort={browse.sort}
        direction={browse.direction}
        onClose={handleCloseSortFilter}
        onSort={browse.setSort}
        onToggleFilter={browse.toggleFilter}
        onClearAll={handleClearFromCard}
      />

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
