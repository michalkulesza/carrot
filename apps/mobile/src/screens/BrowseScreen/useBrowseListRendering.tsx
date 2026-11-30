import { useCallback, useRef, type ComponentProps, type MutableRefObject } from 'react'
import type { ListRenderItemInfo } from 'react-native'
import { RecipeRow } from '../../components/ui'
import BrowseGridTile from './BrowseGridTile'
import type { BrowseListItem } from './helpers'
import { NoResults, SemanticHeader, SemanticLoading } from './ListStates'

type GridTileProps = ComponentProps<typeof BrowseGridTile>

interface UseBrowseListRenderingParams {
  previousIdsRef: MutableRefObject<Set<string> | null>
  searchActive: boolean
  trimmedQuery: string
  semanticHeaderLabel: string
  semanticLoadingLabel: string
  gridTileSize: number
  listEntering: GridTileProps['entering']
  listLayout: GridTileProps['layout']
  onLongPress: GridTileProps['onLongPress']
  onToggleFavourite: GridTileProps['onToggleFavourite']
}

export const useBrowseListRendering = ({
  previousIdsRef,
  searchActive,
  trimmedQuery,
  semanticHeaderLabel,
  semanticLoadingLabel,
  gridTileSize,
  listEntering,
  listLayout,
  onLongPress,
  onToggleFavourite,
}: UseBrowseListRenderingParams) => {
  // Read at render time rather than as deps: a new renderItem would re-render every mounted row on each filter tap,
  // and entering only matters to rows that are mounting now.
  const enteringRef = useRef(listEntering)
  enteringRef.current = listEntering
  const renderListItem = useCallback(
    ({ item }: ListRenderItemInfo<BrowseListItem>) => {
      if (item.type === 'semantic-header') return <SemanticHeader label={semanticHeaderLabel} />
      if (item.type === 'semantic-loading') return <SemanticLoading label={semanticLoadingLabel} />
      if (item.type === 'no-results') return <NoResults query={trimmedQuery} />

      const { recipe } = item
      const isNew = !searchActive && previousIdsRef.current !== null && !previousIdsRef.current.has(recipe.id)

      return (
        <RecipeRow
          recipe={recipe}
          entering={isNew ? enteringRef.current : undefined}
          showDivider={item.showDivider}
          showTags={false}
          popFavourite={false}
          onLongPress={onLongPress}
          onToggleFavourite={onToggleFavourite}
        />
      )
    },
    [
      previousIdsRef,
      onLongPress,
      onToggleFavourite,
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
          entering={isNew ? enteringRef.current : undefined}
          layout={listLayout}
          onLongPress={onLongPress}
          onToggleFavourite={onToggleFavourite}
        />
      )
    },
    [previousIdsRef, gridTileSize, onLongPress, onToggleFavourite, listLayout],
  )

  return { renderListItem, renderGridItem }
}
