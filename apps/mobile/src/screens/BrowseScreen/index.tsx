import { startTransition, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, type FlatList, useWindowDimensions, View } from 'react-native'
import Animated from 'react-native-reanimated'
import { useTranslation } from 'react-i18next'
import { useRouter } from 'expo-router'
import { useRecipes, useSemanticRecipeSearch } from '@carrot/shared/hooks/useRecipes'
import type { RecipeOut } from '@carrot/shared/types'
import {
  activeFilterCount,
  selectedSlugsFor,
  type TaxonomyGroup,
  type DishType,
  type TimeBucket,
} from '@carrot/shared/taxonomy'
import { AppText, usePresentableSheet } from '../../components/ui'
import { mediumHaptic } from '../../components/ui/haptics'
import { useScreenLoading } from '../../hooks/useScreenLoading'
import { useTabScreenInsets } from '../../hooks/useTabScreenInsets'
import { useHousehold } from '../../context/HouseholdContext'
import { useAuth } from '../../context/AuthContext'
import { screenGutter, useMotion } from '../../theme'
import BrowseEmpty from './BrowseEmpty'
import CountLine from './CountLine'
import DishTypeThumbnailPicker from './DishTypeThumbnailPicker'
import FilterRows from './FilterRows'
import FloatingFilterBar from './FloatingFilterBar'
import GroupSheet from './GroupSheet'
import NothingMatches from './NothingMatches'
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
  countPendingChanges,
  getBrowseItemKey,
  getFilterHeaderHeight,
  getFloatingBarHeight,
  getGridRowHeight,
  getGridTileSize,
  getRestingOffset,
  normalizeText,
  sortRecipes,
  type BrowseListItem,
} from './helpers'
import { styles } from './styles'
import { useBrowseFacets } from './useBrowseFacets'
import { useDishTypeThumbnails } from './useDishTypeThumbnails'
import { useBrowseFilters } from './useBrowseFilters'
import { useListChangeAnimations } from './useListChangeAnimations'
import { useBrowseHeader } from './useBrowseHeader'
import { useBrowseAnalytics } from './useBrowseAnalytics'
import { useBrowseView } from './useBrowseView'
import { useBrowseListRendering } from './useBrowseListRendering'
import { useFilterRowsProps } from './useFilterRowsProps'
import { useQuickReturnFilters } from './useQuickReturnFilters'
import { useRecipeActions } from './useRecipeActions'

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
  const { top: headerHeight, bottom: bottomInset } = useTabScreenInsets()
  const listRef = useRef<FlatList<BrowseListItem>>(null)
  const scrollToTop = useCallback(
    () => listRef.current?.scrollToOffset({ offset: getRestingOffset(headerHeight), animated: false }),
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
    clearFilters,
  } = useBrowseFilters(scrollToTop)
  const listFilters = useDeferredValue(filters)
  const { sort } = listFilters
  const hasActiveFilters = activeFilterCount(listFilters) > 0
  const isListPending = listFilters !== filters

  const [sheetOpen, setSheetOpen] = useState(false)
  const handleSheetClosed = useCallback(() => setSheetOpen(false), [])
  const groupSheet = usePresentableSheet(handleSheetClosed)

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

  const { filtered, liveMatchIds, liveMatchCount, counts, available, tileImages } = useBrowseFacets({
    sortedRecipes,
    library: recipesWithOverrides,
    baseRecipes: recipes,
    filters,
    listFilters,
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

  const pendingChangeSize = useMemo(
    () => (liveMatchIds && !searchActive ? countPendingChanges(liveMatchIds, items) : 0),
    [liveMatchIds, searchActive, items],
  )
  const { animateExits, animateEnterAndLayout } = useListChangeAnimations({
    items,
    previousIdsRef,
    sheetOpen,
    pendingChangeSize,
  })
  const listEntering = animateEnterAndLayout ? motion.listEntering : undefined
  const listExiting = animateExits ? motion.listExiting : undefined
  const listLayout = animateEnterAndLayout ? motion.listLayout : undefined

  const hasTiles = available.dishTypes.length > 0
  const filterHeaderHeight = getFilterHeaderHeight(hasTiles)
  const floatingBarHeight = getFloatingBarHeight(hasTiles)
  const listHeaderHeight = searchActive ? 0 : filterHeaderHeight + COUNT_LINE_HEIGHT
  const gridTileSize = getGridTileSize(windowWidth)
  const gridRowHeight = getGridRowHeight(gridTileSize)

  const {
    onScroll,
    scrollDistance,
    progress: floatingProgress,
    interactive: floatingInteractive,
    setLocked: setFloatingLocked,
    reset: resetFloating,
  } = useQuickReturnFilters({
    restingInset: headerHeight,
    bottomInset,
    staticHeight: filterHeaderHeight,
  })

  useEffect(() => {
    setFloatingLocked(sheetOpen)
  }, [sheetOpen, setFloatingLocked])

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
  const { busy, showSpinner } = useScreenLoading(isLoading || isLoadingHouseholds)
  const showError = Boolean(error) && !isFetching
  const listMounted = !busy && viewReady && !showError

  useEffect(() => {
    resetFloating()
  }, [effectiveView, searchActive, hasTiles, listMounted, activeHouseholdId, resetFloating])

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

  const isEmptyBecauseOfFilters = hasActiveFilters && !isListPending && !searchActive && !busy && viewReady && literalRecipes.length === 0
  const browseAnalytics = useBrowseAnalytics({
    filters,
    library: recipesWithOverrides,
    view,
    handlers: { setSort, toggleGroupValue, toggleFavourites, clearGroup, setTime, removeActiveFilter, clearFilters },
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
    clearDishType: trackedClearDishType,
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
      setActiveGroup(group)
      startTransition(() => setSheetOpen(true))
      groupSheet.present()
    },
    [groupSheet],
  )

  const filtersRef = useRef(filters)
  filtersRef.current = filters

  const handleToggleSheetValue = useCallback(
    (group: TaxonomyGroup, slug: string) => {
      if (group === 'time') trackedSetTime(slug === filtersRef.current.time ? null : (slug as TimeBucket))
      else trackedToggleGroupValue(group, slug)
    },
    [trackedSetTime, trackedToggleGroupValue],
  )

  const semanticLoadingLabel = t('recipes.semanticSearchLoading')
  const semanticHeaderLabel = t('recipes.sectionSuggested')

  const { renderListItem, renderGridItem } = useBrowseListRendering({
    previousIdsRef,
    searchActive,
    trimmedQuery,
    semanticHeaderLabel,
    semanticLoadingLabel,
    gridTileSize,
    listEntering,
    listExiting,
    listLayout,
    onLongPress: handleRecipeLongPress,
    onToggleFavourite: handleToggleFavourite,
  })

  const listHeaderStyle = useMemo(() => ({ paddingBottom: isGrid ? GRID_TOP_PAD : 0 }), [isGrid])

  const filterRowsProps = useFilterRowsProps({
    filters,
    libraryCount: recipesWithOverrides.length,
    dishTypes: available.dishTypes,
    dishTypeCounts: counts.dishType,
    tileImages,
    availableGroups: available.groups,
    hasFavourites: available.hasFavourites,
    onToggleDishType: handleToggleDishType,
    onChangeTileThumbnail: thumbnails.handleChangeThumbnail,
    onClearDishType: trackedClearDishType,
    onToggleFavourites: trackedToggleFavourites,
    onOpenGroup: handleOpenGroup,
  })

  const listHeader = useMemo(
    () =>
      searchActive ? null : (
        <View style={listHeaderStyle}>
          <View
            accessibilityElementsHidden={floatingInteractive}
            importantForAccessibility={floatingInteractive ? 'no-hide-descendants' : 'auto'}
          >
            <FilterRows variant="full" {...filterRowsProps} />
          </View>
          <CountLine
            count={literalRecipes.length}
            sort={sort}
            hasActiveFilters={hasActiveFilters}
            onSortChange={trackedSetSort}
            onClearAll={handleClearFromCountLine}
          />
        </View>
      ),
    [
      searchActive,
      listHeaderStyle,
      floatingInteractive,
      filterRowsProps,
      literalRecipes.length,
      sort,
      hasActiveFilters,
      trackedSetSort,
      handleClearFromCountLine,
    ],
  )

  const listEmpty = useMemo(
    () =>
      hasActiveFilters ? (
        <NothingMatches
          library={recipesWithOverrides}
          filters={listFilters}
          onRemoveFilter={trackedRemoveActiveFilter}
          onRemoveMostRestrictive={removeMostRestrictive}
          onClearAll={handleClearFromEmptyState}
        />
      ) : (
        <BrowseEmpty onAddRecipe={handleAddRecipe} />
      ),
    [hasActiveFilters, recipesWithOverrides, listFilters, trackedRemoveActiveFilter, removeMostRestrictive, handleClearFromEmptyState, handleAddRecipe],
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

  if (showError && error) {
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
        <Animated.FlatList
          key={effectiveView}
          ref={listRef}
          data={items}
          keyExtractor={getBrowseItemKey}
          renderItem={isGrid ? renderGridItem : renderListItem}
          getItemLayout={isGrid ? getGridItemLayout : getListItemLayout}
          itemLayoutAnimation={listLayout}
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
      </Animated.View>
      {searchActive ? null : (
        <FloatingFilterBar
          top={headerHeight}
          height={floatingBarHeight}
          progress={floatingProgress}
          interactive={floatingInteractive}
          {...filterRowsProps}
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
        resultCount={liveMatchCount}
        onToggle={handleToggleSheetValue}
        onClear={trackedClearGroup}
      />
    </View>
  )
}

export default BrowseScreen
