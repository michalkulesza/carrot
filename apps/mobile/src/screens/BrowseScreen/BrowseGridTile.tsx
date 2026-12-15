import { memo, useCallback, useMemo, type ComponentProps } from 'react'
import Animated, { type EntryOrExitLayoutType } from 'react-native-reanimated'
import { useRouter } from 'expo-router'
import { useTranslation } from 'react-i18next'
import type { RecipeOut } from '@carrot/shared/types'
import type { ContextMenuAnchor } from '../../components/ContextMenu'
import { RecipeTile } from '../../components/ui'

interface BrowseGridTileProps {
  recipe: RecipeOut
  size: number
  entering?: EntryOrExitLayoutType
  exiting?: EntryOrExitLayoutType
  layout?: ComponentProps<typeof Animated.View>['layout']
  onLongPress: (recipeId: string, anchor: ContextMenuAnchor) => void
  onToggleFavourite: (recipeId: string) => void
}

const BrowseGridTile = ({ recipe, size, entering, exiting, layout, onLongPress, onToggleFavourite }: BrowseGridTileProps) => {
  const { t } = useTranslation()
  const router = useRouter()
  const { id, title, total_time_minutes: minutes, kcal_per_serving: kcal, is_favourite: favourite } = recipe

  const meta = [minutes ? t('browse.minutes', { count: minutes }) : null, kcal ? t('browse.kcal', { count: kcal }) : null]
    .filter(Boolean)
    .join(' · ')
  const favouriteLabel = favourite ? t('recipes.removeFromFavourites') : t('recipes.addToFavourites')
  const wrapperStyle = useMemo(() => ({ width: size }), [size])

  const handlePress = useCallback(() => router.push({ pathname: '/recipe/[id]', params: { id, title } }), [router, id, title])
  const handleLongPress = useCallback((anchor: ContextMenuAnchor) => onLongPress(id, anchor), [onLongPress, id])
  const handleToggleFavourite = useCallback(() => onToggleFavourite(id), [onToggleFavourite, id])

  return (
    <Animated.View entering={entering} exiting={exiting} layout={layout} style={wrapperStyle}>
      <RecipeTile
        title={title}
        meta={meta}
        imageUrl={recipe.thumbnail_url}
        size={size}
        uniformHeight
        spacious
        popFavourite={false}
        isFavourite={favourite}
        favouriteLabel={favouriteLabel}
        onToggleFavourite={handleToggleFavourite}
        onPress={handlePress}
        onLongPress={handleLongPress}
      />
    </Animated.View>
  )
}

export default memo(BrowseGridTile)
