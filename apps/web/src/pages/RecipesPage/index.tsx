import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useState,
  type TransitionEvent,
} from 'react'
import { AnimatePresence } from 'framer-motion'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router-dom'
import type { RecipeOut } from '@carrot/shared/types'
import PageHeader from '../../components/PageHeader'
import NextMealCard from '../../components/NextMealCard'
import RecipesTable from '../../components/RecipesTable'
import { useHousehold } from '../../context/useHousehold'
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
import RegionErrorFallback from '../../components/RegionErrorFallback'
import RegionErrorBoundary from '../../components/RegionErrorBoundary'
import RecipeCard from './RecipeCard'
import RecipeGrid from './RecipeGrid'
import RecipePreview from './RecipePreview'
import RecipesLoadingSkeleton from './RecipesLoadingSkeleton'
import DishTypeChipsSkeleton from './DishTypeChipsSkeleton'
import FilterBarSkeleton from './FilterBarSkeleton'
import SkeletonRegion from '../../components/Skeleton/SkeletonRegion'
import NoRecipesEmptyState from './NoRecipesEmptyState'
import NoMatchingRecipesEmptyState from './NoMatchingRecipesEmptyState'
import BulkBar from './BulkBar'
import RecipeActionModals from './RecipeActions/RecipeActionModals'
import { useRecipeActions } from './RecipeActions/useRecipeActions'
import { useRecipeSelection } from './useRecipeSelection'
import { useRecipePreviewParam } from './useRecipePreviewParam'
import { usePreviewSidebarFold } from './usePreviewSidebarFold'
import { useFavouriteOverrides } from './useFavouriteOverrides'
import { usePreviewFocusReturn } from './usePreviewFocusReturn'
import { useAnnounceResultCount } from './useAnnounceResultCount'
import { useRecipeBrowseState } from './useRecipeBrowseState'
import { useMediaQuery } from '../../components/Auth/FeatureOrbit/useMediaQuery'
import { useRouteNavigation } from '../../routing/useRouteNavigation'
import {
  applyFavouriteOverrides,
  filterValueLabel,
  filterEntries,
} from './helpers'

interface RecipesPageProps {
  recipes: RecipeOut[]
  loading: boolean
  error: boolean
  onRetry: () => void
  onRecipeDeleted: (id: string) => void
  onAddRecipe: () => void
}

const DESKTOP_MD_QUERY = '(min-width: 768px)'

const RecipesPage = ({
  recipes,
  loading,
  error,
  onRetry,
  onRecipeDeleted,
  onAddRecipe,
}: RecipesPageProps) => {
  const { activeHouseholdId } = useHousehold()
  const { t } = useTranslation()
  const { openRecipe } = useRouteNavigation()
  const [sortFilterOpen, setSortFilterOpen] = useState(false)
  const [searchFocusRequest, setSearchFocusRequest] = useState(0)
  const location = useLocation()
  const navigate = useNavigate()
  const isDesktop = useMediaQuery(DESKTOP_MD_QUERY)
  const { previewId, openPreview, closePreview } = useRecipePreviewParam()
  const previewOpen = isDesktop && previewId !== null
  // True from the start of the list's width animation until it settles; keeps the table from showing a sideways scrollbar mid-way.
  const [listAnimating, setListAnimating] = useState(false)
  // Child hover transitions bubble up; only the list's own width transition counts.
  const handleListAnimationStart = useCallback(
    (e: TransitionEvent<HTMLDivElement>) => {
      if (e.target === e.currentTarget && e.propertyName === 'width')
        setListAnimating(true)
    },
    []
  )
  const handleListAnimationComplete = useCallback(
    (e: TransitionEvent<HTMLDivElement>) => {
      if (e.target === e.currentTarget && e.propertyName === 'width')
        setListAnimating(false)
    },
    []
  )
  usePreviewSidebarFold(previewOpen)
  usePreviewFocusReturn(previewOpen ? previewId : null)

  const { favouriteOverrides, handleToggleFavourite } = useFavouriteOverrides()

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
  const displayedIds = useMemo(() => displayed.map((r) => r.id), [displayed])
  const selection = useRecipeSelection(displayedIds)
  const searchQuery = filters.q
  const { groups: filterGroups, dishTypes } = useMemo(
    () => availableGroups(recipes),
    [recipes]
  )
  const previewRecipe = useMemo(
    () => recipes.find((recipe) => recipe.id === previewId),
    [recipes, previewId]
  )

  // The input follows keystrokes at once; matching for the dropdown runs a beat behind.
  const deferredQuery = useDeferredValue(browse.query)
  const search = useRecipeSearch(
    recipes,
    deferredQuery,
    activeHouseholdId ?? 'personal'
  )

  useAnnounceResultCount(
    displayed.length,
    recipes.length,
    activeFilterCount,
    loading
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

  const handleRecipeDeleted = useCallback(
    (id: string) => {
      if (id === previewId) closePreview()
      onRecipeDeleted(id)
    },
    [previewId, closePreview, onRecipeDeleted]
  )

  const actions = useRecipeActions({
    selection,
    displayedRecipes: displayed,
    onEdit: openEdit,
    onRecipeDeleted: handleRecipeDeleted,
  })

  const { requestDelete } = actions

  // A previewed recipe that was deleted, moved away or filtered out closes the preview.
  const previewMissing = previewOpen && !displayedIds.includes(previewId)
  useEffect(() => {
    if (previewMissing && !loading) closePreview()
  }, [previewMissing, loading, closePreview])

  const handleOpenPreview = useCallback(
    (recipe: RecipeOut) => openPreview(recipe.id),
    [openPreview]
  )

  const handleToggleRowSelection = useCallback(
    (recipe: RecipeOut) => {
      if (selection.isSelecting) selection.toggle(recipe.id)
      else selection.start(recipe.id)
    },
    [selection]
  )
  const handleToggleGridSelection = useCallback(
    (id: string) => {
      if (selection.isSelecting) selection.toggle(id)
      else selection.start(id)
    },
    [selection]
  )
  const gridSelection = useMemo(
    () => ({
      isSelecting: selection.isSelecting,
      selectedIds: selection.selectedIds,
      onToggle: handleToggleGridSelection,
    }),
    [selection.isSelecting, selection.selectedIds, handleToggleGridSelection]
  )
  const tableSelection = useMemo(
    () => ({
      isSelecting: selection.isSelecting,
      selectedIds: selection.selectedIds,
      onToggle: handleToggleRowSelection,
    }),
    [selection.isSelecting, selection.selectedIds, handleToggleRowSelection]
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

  // Home's search launcher arrives with `focusSearch`: focus once, then drop the flag so Back/refresh don't.
  const focusSearchOnArrival =
    (location.state as { focusSearch?: boolean } | null)?.focusSearch === true
  const [prevFocusOnArrival, setPrevFocusOnArrival] =
    useState(focusSearchOnArrival)
  if (focusSearchOnArrival !== prevFocusOnArrival) {
    setPrevFocusOnArrival(focusSearchOnArrival)
    if (focusSearchOnArrival) setSearchFocusRequest((n) => n + 1)
  }
  useEffect(() => {
    if (!focusSearchOnArrival) return
    navigate(
      {
        pathname: location.pathname,
        search: location.search,
        hash: location.hash,
      },
      { replace: true, state: null }
    )
  }, [
    focusSearchOnArrival,
    location.hash,
    location.pathname,
    location.search,
    navigate,
  ])

  const handleOpenSortFilter = useCallback(() => setSortFilterOpen(true), [])
  const handleCloseSortFilter = useCallback(() => setSortFilterOpen(false), [])

  const searchInput = (
    <RecipeSearch
      search={search}
      recipeCount={recipes.length}
      loading={loading}
      searchQuery={browse.query}
      showAddedBy={!!activeHouseholdId}
      onSearchQueryChange={setQuery}
      onSelectResult={handleSelectSearchResult}
      focusRequest={searchFocusRequest}
    />
  )

  return (
    <div className="md:relative md:flex md:h-[calc(100dvh-1rem)] md:min-h-0 md:min-w-0 md:flex-col md:overflow-hidden">
      {isDesktop ? (
        <RecipesHeader
          totalCount={recipes.length}
          loading={loading}
          searchSlot={searchInput}
          badgeCount={browse.sortFilterBadgeCount}
          view={view}
          onViewChange={browse.setView}
          onOpenSortFilter={handleOpenSortFilter}
          onAddRecipe={onAddRecipe}
        />
      ) : (
        <>
          <div className="contents">
            <PageHeader title={t('nav.recipes')} />
          </div>
          <div className="px-4 mt-3">{searchInput}</div>
        </>
      )}

      <div className="md:flex md:min-h-0 md:min-w-0 md:flex-1 md:flex-row">
        {/* md:w-100 = PREVIEW_LAYOUT.listWidthPx (400px); the CSS transition mirrors widthSeconds / ease. */}
        <div
          className={`w-full md:flex md:min-h-0 md:min-w-0 md:flex-none md:flex-col md:transition-[width] md:duration-500 md:ease-[cubic-bezier(0.22,0.8,0.2,1)] motion-reduce:transition-none ${
            previewOpen ? 'md:w-100' : ''
          }`}
          onTransitionRun={handleListAnimationStart}
          onTransitionEnd={handleListAnimationComplete}
          onTransitionCancel={handleListAnimationComplete}
        >
          {!isDesktop && (
            <>
              <div className="px-4 mt-3">
                <NextMealCard />
              </div>

              <div>
                {loading ? (
                  <FilterBarSkeleton />
                ) : (
                  <FilterBar
                    groups={filterGroups}
                    filters={filters}
                    onToggleFilterFavourites={browse.toggleFavourite}
                    onToggleGroupValue={browse.toggleFilter}
                  />
                )}
              </div>
            </>
          )}

          {loading ? (
            <DishTypeChipsSkeleton />
          ) : (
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
          )}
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
            <SkeletonRegion className="md:flex md:min-h-0 md:min-w-0 md:flex-1 md:flex-col">
              <RecipesLoadingSkeleton view={view} compact={previewOpen} />
            </SkeletonRegion>
          ) : error ? (
            <RegionErrorFallback className="py-16" onRetry={onRetry} />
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
              {!isDesktop ? (
                <div className="flex flex-col gap-3 px-4 mt-4">
                  {displayed.map((r) => (
                    <RecipeCard
                      key={r.id}
                      recipe={r}
                      onView={openView}
                      onEdit={openEdit}
                      onDelete={requestDelete}
                      onToggleTag={browse.toggleFilter}
                      onToggleFavourite={handleToggleFavourite}
                    />
                  ))}
                </div>
              ) : view === 'grid' && !previewOpen ? (
                <div className="hidden md:block md:min-h-0 md:flex-1 md:overflow-y-auto md:scroll-pb-24">
                  <RecipeGrid
                    recipes={displayed}
                    getMenuItems={actions.buildMenuItems}
                    onOpen={handleOpenPreview}
                    onToggleFavourite={handleToggleFavourite}
                    selection={gridSelection}
                    activeRecipeId={previewId}
                  />
                </div>
              ) : (
                <div className="hidden md:min-h-0 md:min-w-0 md:flex-1 md:overflow-hidden md:flex">
                  <RecipesTable
                    recipes={displayed}
                    compact={previewOpen}
                    animating={listAnimating}
                    activeRecipeId={previewOpen ? previewId : null}
                    sortKey={browse.sort}
                    sortDir={browse.direction}
                    onSortChange={handleHeaderSort}
                    onRowClick={handleOpenPreview}
                    onPlan={actions.openPlan}
                    getMenuItems={actions.buildMenuItems}
                    selection={tableSelection}
                    onToggleFavourite={handleToggleFavourite}
                  />
                </div>
              )}
            </>
          )}
        </div>
        <AnimatePresence>
          {previewOpen && previewId && (
            <RecipePreview
              key="preview"
              recipeId={previewId}
              initialRecipe={previewRecipe}
              view={view}
              onClose={closePreview}
              onDeleted={closePreview}
            />
          )}
        </AnimatePresence>
      </div>

      <RegionErrorBoundary region="sortFilter">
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
      </RegionErrorBoundary>

      <BulkBar
        active={selection.isSelecting}
        previewOpen={previewOpen}
        bulk={actions.bulk}
      />
      <RecipeActionModals actions={actions} />
    </div>
  )
}

export default RecipesPage
