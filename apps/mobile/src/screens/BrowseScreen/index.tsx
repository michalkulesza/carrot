import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import {
  ActivityIndicator,
  type FlatList,
  type ListRenderItemInfo,
  useWindowDimensions,
  View,
} from 'react-native'
import Animated, { LayoutAnimationConfig } from 'react-native-reanimated'
import { useTranslation } from 'react-i18next'
import { useRouter } from 'expo-router'
import { useRecipes, useSemanticRecipeSearch } from '@carrot/shared/hooks/useRecipes'
import type { RecipeOut } from '@carrot/shared/types'
import {
  activeFilterCount,
  selectedSlugsFor,
  type BrowseFilterState,
  type TaxonomyGroup,
  type DishType,
} from '@carrot/shared/taxonomy'
import { AppText, RecipeRow, usePresentableSheet } from '../../components/ui'
import { mediumHaptic } from '../../components/ui/haptics'
import { useScreenLoading } from '../../hooks/useScreenLoading'
import { useTabScreenInsets } from '../../hooks/useTabScreenInsets'
import { useHousehold } from '../../context/HouseholdContext'
import { useAuth } from '../../context/AuthContext'
import { screenGutter, useMotion } from '../../theme'
import BrowseEmpty from './BrowseEmpty'
import BrowseGridTile from './BrowseGridTile'
import CountLine from './CountLine'
import DishTypeThumbnailPicker from './DishTypeThumbnailPicker'
import FilterHeader from './FilterHeader'
import FiltersSheet from './FiltersSheet'
import GroupSheet from './GroupSheet'
import { NoResults, SemanticHeader, SemanticLoading } from './ListStates'
import NothingMatches from './NothingMatches'
import TimeSheet from './TimeSheet'
import {
  COUNT_LINE_HEIGHT,
  GRID_COLUMNS,
  GRID_COLUMN_GAP,
  GRID_ROW_GAP,
  GRID_TOP_PAD,
  applyFavouriteOverrides,
  buildBrowseItems,
  buildGridLayouts,
  buildItemLayouts,
  buildRecipeIndex,
  countRemovedRecipes,
  getBrowseItemKey,
  getFilterHeaderHeight,
  getGridRowHeight,
  getGridTileSize,
  normalizeText,
  sortRecipes,
  type BrowseListItem,
} from './helpers'
import { styles } from './styles'
import { useBrowseFacets } from './useBrowseFacets'
import { useDishTypeThumbnails } from './useDishTypeThumbnails'
import { useBrowseFilters } from './useBrowseFilters'
import { useBrowseHeader } from './useBrowseHeader'
import { useBrowseAnalytics } from './useBrowseAnalytics'
import { useBrowseView } from './useBrowseView'
import { useCollapsingHeader } from './useCollapsingHeader'
import { useRecipeActions } from './useRecipeActions'

const SKIP_EXIT_ANIMATION_THRESHOLD = 20
const GRID_COLUMN_WRAPPER_STYLE = { gap: GRID_COLUMN_GAP, paddingHorizontal: screenGutter, paddingBottom: GRID_ROW_GAP }

const BrowseScreen = () => {
  const router = useRouter()
  const { t } = useTranslation()
  const motion = useMotion()
  const { width: windowWidth } = useWindowDimensions()
  const { user, loading: authLoading } = useAuth()
  const { isLoadingHouseholds, activeHouseholdId } = useHousehold()
  const dataQueriesEnabled = !authLoading && user !== null && !isLoadingHouseholds && activeHouseholdId != null
  const { recipes, isLoading, isFetching, error } = useRecipes(dataQueriesEnabled)

  const [query, setQuery] = useState('')
  const deferredQuery = useDeferredValue(query)
  const [activeGroup, setActiveGroup] = useState<TaxonomyGroup>('diet')
  const { top: headerHeight } = useTabScreenInsets()
  const listRef = useRef<FlatList<BrowseListItem>>(null)
  // The list is inset below the transparent header, so its resting offset is negative.
  const scrollToTop = useCallback(
    () => listRef.current?.scrollToOffset({ offset: -headerHeight, animated: false }),
    [headerHeight],
  )
  const {
    filters,
    setSort,
    toggleGroupValue,
    toggleFavourites,
    clearGroup,
    setTime,
    removeActiveFilter,
    applyFilters,
    clearFilters,
  } = useBrowseFilters(scrollToTop)
  const { sort } = filters
  const activeCount = activeFilterCount(filters)
  const hasActiveFilters = activeCount > 0

  const filtersSheet = usePresentableSheet()
  const groupSheet = usePresentableSheet()
  const timeSheet = usePresentableSheet()

  const { onScroll, progress: collapseProgress, scrollDistance } = useCollapsingHeader(headerHeight)

  const handleSearchChangeText = useCallback((e: { nativeEvent: { text: string } }) => setQuery(e.nativeEvent.text), [])
  const handleSearchCancel = useCallback(() => {
    mediumHaptic()
    setQuery('')
  }, [])

  const trimmedQuery = deferredQuery.trim()
  const searchActive = trimmedQuery.length > 0
  const normalizedQuery = useMemo(() => normalizeText(deferredQuery), [deferredQuery])

  const { semanticRecipes, isSemanticLoading } = useSemanticRecipeSearch(
    deferredQuery,
    user ? `${user.id}:${activeHouseholdId ?? 'personal'}` : null,
  )

  const recipeLookupRef = useRef(new Map<string, RecipeOut>())
  const getRecipe = useCallback((id: string) => recipeLookupRef.current.get(id), [])
  const { favouriteOverrides, handleRecipeLongPress, handleToggleFavourite } = useRecipeActions(getRecipe)

  const previousIdsRef = useRef<Set<string> | null>(null)

  const recipeIndex = useMemo(() => buildRecipeIndex(recipes), [recipes])
  const recipesWithOverrides = useMemo(
    () => applyFavouriteOverrides(recipes, favouriteOverrides),
    [recipes, favouriteOverrides],
  )
  const semanticWithOverrides = useMemo(
    () => applyFavouriteOverrides(semanticRecipes, favouriteOverrides),
    [semanticRecipes, favouriteOverrides],
  )
  const sortedRecipes = useMemo(
    () => sortRecipes(recipesWithOverrides, sort, recipeIndex),
    [recipesWithOverrides, sort, recipeIndex],
  )

  const thumbnails = useDishTypeThumbnails()

  const { filtered, counts, available, tileImages } = useBrowseFacets({
    sortedRecipes,
    library: recipesWithOverrides,
    baseRecipes: recipes,
    filters,
    hasActiveFilters,
    tileOverrides: thumbnails.overrides,
  })

  const literalRecipes = useMemo(() => {
    if (!searchActive) return filtered

    return sortedRecipes.filter((r) => recipeIndex.normalizedTitles.get(r.id)?.includes(normalizedQuery))
  }, [filtered, sortedRecipes, searchActive, normalizedQuery, recipeIndex])

  const similarRecipes = useMemo(() => {
    if (!searchActive) return []
    const literalIds = new Set(literalRecipes.map((r) => r.id))

    return semanticWithOverrides.filter((r) => !literalIds.has(r.id))
  }, [searchActive, literalRecipes, semanticWithOverrides])

  const items = useMemo(
    () =>
      buildBrowseItems({
        literal: literalRecipes,
        semantic: similarRecipes,
        hasQuery: searchActive,
        isSemanticLoading,
      }),
    [literalRecipes, similarRecipes, searchActive, isSemanticLoading],
  )

  const skipExiting = useMemo(
    () =>
      previousIdsRef.current !== null &&
      countRemovedRecipes(previousIdsRef.current, items) > SKIP_EXIT_ANIMATION_THRESHOLD,
    [items],
  )

  const hasTiles = available.dishTypes.length > 0
  const filterHeaderHeight = getFilterHeaderHeight(hasTiles)
  const listHeaderHeight = searchActive ? 0 : filterHeaderHeight + COUNT_LINE_HEIGHT
  const gridTileSize = getGridTileSize(windowWidth)
  const gridRowHeight = getGridRowHeight(gridTileSize)

  const { view, viewReady, toggleView, fadeStyle } = useBrowseView({
    listRef,
    scrollDistance,
    headerSpace: listHeaderHeight,
    restingInset: headerHeight,
    gridRowHeight,
  })
  const effectiveView = searchActive ? 'list' : view
  const isGrid = effectiveView === 'grid'

  useBrowseHeader({
    view,
    onToggleView: toggleView,
    onSearchChangeText: handleSearchChangeText,
    onSearchCancel: handleSearchCancel,
  })
  const { busy, showSpinner } = useScreenLoading(isLoading)

  useEffect(() => {
    if (busy) return

    const ids = new Set<string>()
    for (const item of items) if (item.type === 'recipe') ids.add(item.recipe.id)
    previousIdsRef.current = ids
  }, [busy, items])

  const gridHeaderHeight = isGrid ? listHeaderHeight + GRID_TOP_PAD : listHeaderHeight
  const itemLayouts = useMemo(() => buildItemLayouts(items, listHeaderHeight), [items, listHeaderHeight])
  const getListItemLayout = useCallback(
    (_: ArrayLike<BrowseListItem> | null | undefined, index: number) => itemLayouts[index],
    [itemLayouts],
  )
  const getGridItemLayout = useMemo(
    () => buildGridLayouts(gridRowHeight, gridHeaderHeight),
    [gridRowHeight, gridHeaderHeight],
  )

  recipeLookupRef.current = useMemo(() => {
    const lookup = new Map<string, RecipeOut>()
    for (const r of recipesWithOverrides) lookup.set(r.id, r)
    for (const r of semanticWithOverrides) if (!lookup.has(r.id)) lookup.set(r.id, r)
    return lookup
  }, [recipesWithOverrides, semanticWithOverrides])

  const isEmptyBecauseOfFilters = hasActiveFilters && !searchActive && !busy && viewReady && literalRecipes.length === 0
  const browseAnalytics = useBrowseAnalytics({
    filters,
    library: recipesWithOverrides,
    view,
    handlers: { setSort, toggleGroupValue, toggleFavourites, clearGroup, setTime, removeActiveFilter, applyFilters, clearFilters },
    trimmedQuery,
    literalCount: literalRecipes.length,
    semanticCount: similarRecipes.length,
    isSemanticLoading,
    isEmptyBecauseOfFilters,
  })
  const {
    setSort: trackedSetSort,
    toggleGroupValue: trackedToggleGroupValue,
    toggleFavourites: trackedToggleFavourites,
    clearGroup: trackedClearGroup,
    setTime: trackedSetTime,
    removeActiveFilter: trackedRemoveActiveFilter,
    removeMostRestrictive,
    applyFilters: trackedApplyFilters,
    clearFromCountLine,
    clearFromEmptyState,
  } = browseAnalytics

  const handleClearFromCountLine = useCallback(() => {
    mediumHaptic()
    clearFromCountLine()
  }, [clearFromCountLine])

  const handleClearFromEmptyState = useCallback(() => {
    mediumHaptic()
    clearFromEmptyState()
  }, [clearFromEmptyState])

  const handleAddRecipe = useCallback(() => {
    router.navigate({ pathname: '/(tabs)/home', params: { openAddRecipe: '1' } })
  }, [router])

  const handleToggleDishType = useCallback(
    (dishType: DishType) => trackedToggleGroupValue('dishType', dishType),
    [trackedToggleGroupValue],
  )

  const handleOpenGroup = useCallback(
    (group: TaxonomyGroup) => {
      if (group === 'time') {
        timeSheet.present()
        return
      }

      setActiveGroup(group)
      groupSheet.present()
    },
    [groupSheet, timeSheet],
  )

  const handleApplyDraft = useCallback((draft: BrowseFilterState) => trackedApplyFilters(draft), [trackedApplyFilters])

  const semanticLoadingLabel = t('recipes.semanticSearchLoading')
  const semanticHeaderLabel = t('recipes.sectionSuggested')

  const renderListItem = useCallback(
    ({ item, index }: ListRenderItemInfo<BrowseListItem>) => {
      if (item.type === 'semantic-header') return <SemanticHeader label={semanticHeaderLabel} />
      if (item.type === 'semantic-loading') return <SemanticLoading label={semanticLoadingLabel} />
      if (item.type === 'no-results') return <NoResults query={trimmedQuery} />

      const { recipe } = item
      const isNew = !searchActive && previousIdsRef.current !== null && !previousIdsRef.current.has(recipe.id)
      const showDivider = items[index + 1]?.type === 'recipe'

      return (
        <RecipeRow
          recipe={recipe}
          entering={isNew ? motion.listEntering : undefined}
          exiting={motion.listExiting}
          showDivider={showDivider}
          showTags={false}
          popFavourite={false}
          onLongPress={handleRecipeLongPress}
          onToggleFavourite={handleToggleFavourite}
        />
      )
    },
    [
      handleRecipeLongPress,
      handleToggleFavourite,
      items,
      motion.listEntering,
      motion.listExiting,
      searchActive,
      semanticHeaderLabel,
      semanticLoadingLabel,
      trimmedQuery,
    ],
  )

  const renderGridItem = useCallback(
    ({ item }: ListRenderItemInfo<BrowseListItem>) => {
      if (item.type !== 'recipe') return null

      const { recipe } = item
      const isNew = previousIdsRef.current !== null && !previousIdsRef.current.has(recipe.id)

      return (
        <BrowseGridTile
          recipe={recipe}
          size={gridTileSize}
          entering={isNew ? motion.listEntering : undefined}
          exiting={motion.listExiting}
          layout={motion.listLayout}
          onLongPress={handleRecipeLongPress}
          onToggleFavourite={handleToggleFavourite}
        />
      )
    },
    [gridTileSize, handleRecipeLongPress, handleToggleFavourite, motion.listEntering, motion.listExiting, motion.listLayout],
  )

  const listHeaderStyle = useMemo(
    () => ({ paddingTop: filterHeaderHeight, paddingBottom: isGrid ? GRID_TOP_PAD : 0 }),
    [filterHeaderHeight, isGrid],
  )

  const listHeader = useMemo(
    () =>
      searchActive ? null : (
        <View style={listHeaderStyle}>
          <CountLine
            count={literalRecipes.length}
            sort={sort}
            hasActiveFilters={hasActiveFilters}
            onSortChange={trackedSetSort}
            onClearAll={handleClearFromCountLine}
          />
        </View>
      ),
    [searchActive, listHeaderStyle, literalRecipes.length, sort, hasActiveFilters, trackedSetSort, handleClearFromCountLine],
  )

  const listEmpty = useMemo(
    () =>
      hasActiveFilters ? (
        <NothingMatches
          library={recipesWithOverrides}
          filters={filters}
          onRemoveFilter={trackedRemoveActiveFilter}
          onRemoveMostRestrictive={removeMostRestrictive}
          onClearAll={handleClearFromEmptyState}
        />
      ) : (
        <BrowseEmpty onAddRecipe={handleAddRecipe} />
      ),
    [hasActiveFilters, recipesWithOverrides, filters, trackedRemoveActiveFilter, removeMostRestrictive, handleClearFromEmptyState, handleAddRecipe],
  )

  const gridProps = isGrid ? { numColumns: GRID_COLUMNS, columnWrapperStyle: GRID_COLUMN_WRAPPER_STYLE } : null
  const groupSelected = useMemo(() => selectedSlugsFor(filters, activeGroup), [filters, activeGroup])

  if (busy || !viewReady) {
    return (
      <View style={styles.center}>
        {showSpinner && <ActivityIndicator size="large" accessibilityLabel={t('common.loading')} />}
      </View>
    )
  }

  if (error && !isFetching) {
    return (
      <View style={styles.center}>
        <AppText tone="error" style={styles.errorText}>
          {error.message}
        </AppText>
      </View>
    )
  }

  return (
    <View style={styles.screen}>
      <Animated.View style={[styles.results, fadeStyle]}>
        <LayoutAnimationConfig skipExiting={skipExiting}>
          <Animated.FlatList
            key={effectiveView}
            ref={listRef}
            data={items}
            keyExtractor={getBrowseItemKey}
            renderItem={isGrid ? renderGridItem : renderListItem}
            getItemLayout={isGrid ? getGridItemLayout : getListItemLayout}
            itemLayoutAnimation={motion.listLayout}
            onScroll={onScroll}
            scrollEventThrottle={16}
            contentInsetAdjustmentBehavior="automatic"
            contentContainerStyle={styles.listContent}
            keyboardDismissMode="on-drag"
            keyboardShouldPersistTaps="handled"
            ListHeaderComponent={listHeader}
            ListEmptyComponent={listEmpty}
            removeClippedSubviews
            windowSize={7}
            initialNumToRender={10}
            maxToRenderPerBatch={10}
            {...gridProps}
          />
        </LayoutAnimationConfig>
      </Animated.View>
      {searchActive ? null : (
        <FilterHeader
          top={headerHeight}
          collapseProgress={collapseProgress}
          filters={filters}
          activeCount={activeCount}
          dishTypes={available.dishTypes}
          dishTypeCounts={counts.dishType}
          tileImages={tileImages}
          availableGroups={available.groups}
          hasFavourites={available.hasFavourites}
          onToggleDishType={handleToggleDishType}
          onChangeTileThumbnail={thumbnails.handleChangeThumbnail}
          onOpenFilters={filtersSheet.present}
          onToggleFavourites={trackedToggleFavourites}
          onOpenGroup={handleOpenGroup}
          onClearGroup={trackedClearGroup}
        />
      )}
      <DishTypeThumbnailPicker
        dishType={thumbnails.pickerDishType}
        recipes={recipes}
        overrides={thumbnails.overrides}
        onSelect={thumbnails.handleSelectRecipe}
        onDismiss={thumbnails.handleDismissPicker}
      />
      <GroupSheet
        sheet={groupSheet}
        group={activeGroup}
        selected={groupSelected}
        counts={counts[activeGroup]}
        onToggle={trackedToggleGroupValue}
      />
      <TimeSheet sheet={timeSheet} time={filters.time} counts={counts.time} onChange={trackedSetTime} />
      <FiltersSheet sheet={filtersSheet} filters={filters} library={recipesWithOverrides} onApply={handleApplyDraft} />
    </View>
  )
}

export default BrowseScreen
