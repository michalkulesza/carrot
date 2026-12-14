import { memo, useCallback, useMemo } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import Animated, { type EntryOrExitLayoutType } from 'react-native-reanimated'
import { Link } from 'expo-router'
import { useTranslation } from 'react-i18next'
import type { ContextMenuAnchor } from '../ContextMenu'
import { useMeasuredAnchor } from '../../hooks/useMeasuredAnchor'
import type { RecipeOut } from '@carrot/shared/types'
import { taxonomyEntries, taxonomyLabel } from '@carrot/shared/taxonomy'
import AppText from './AppText'
import FavouriteButton from './FavouriteButton'
import PillRow from './PillRow'
import Thumbnail from './Thumbnail'
import { lightHaptic } from './haptics'
import { palette, space, screenGutter, usePressScale } from '../../theme'

interface RecipeRowProps {
  recipe: RecipeOut
  entering?: EntryOrExitLayoutType
  exiting?: EntryOrExitLayoutType
  showDivider?: boolean
  showTags?: boolean
  popFavourite?: boolean
  onLongPress: (recipeId: string, anchor: ContextMenuAnchor) => void
  onToggleFavourite: (recipeId: string) => void
}

const THUMBNAIL_SIZE = 88
const COMPACT_THUMBNAIL_SIZE = 64
const DIVIDER_WIDTH = 0.5
const COMPACT_PADDING_VERTICAL = 10
const COMPACT_GAP = 14
const COMPACT_BODY_GAP = 3

export const RECIPE_ROW_HEIGHT = THUMBNAIL_SIZE + space.md * 2 + DIVIDER_WIDTH
export const RECIPE_ROW_COMPACT_HEIGHT = COMPACT_THUMBNAIL_SIZE + COMPACT_PADDING_VERTICAL * 2 + DIVIDER_WIDTH

const RecipeRow = ({
  recipe,
  entering,
  exiting,
  showDivider = true,
  showTags = true,
  popFavourite = true,
  onLongPress,
  onToggleFavourite,
}: RecipeRowProps) => {
  const { t } = useTranslation()
  const { animatedStyle, onPressIn, onPressOut } = usePressScale()
  const { id, title, taxonomy, total_time_minutes: minutes, kcal_per_serving: kcal, is_favourite: favourite } = recipe

  const meta = [minutes ? t('browse.minutes', { count: minutes }) : null, kcal ? t('browse.kcal', { count: kcal }) : null]
    .filter(Boolean)
    .join(' · ')
  const tagItems = useMemo(
    () =>
      showTags
        ? taxonomyEntries(taxonomy).map(({ group, slug }) => ({ key: `${group}:${slug}`, label: taxonomyLabel(t, group, slug) }))
        : [],
    [showTags, taxonomy, t],
  )
  const tagItemsKey = tagItems.map((item) => item.label).join('|')
  const favouriteLabel = favourite ? t('recipes.removeFromFavourites') : t('recipes.addToFavourites')

  const href = useMemo(() => ({ pathname: '/recipe/[id]' as const, params: { id, title } }), [id, title])
  const reportLongPress = useCallback((anchor: ContextMenuAnchor) => onLongPress(id, anchor), [onLongPress, id])
  const { ref, measure: handleLongPress } = useMeasuredAnchor(reportLongPress)
  const handleToggleFavourite = useCallback(() => onToggleFavourite(id), [onToggleFavourite, id])
  const containerStyle = useMemo(
    () => [styles.container, showTags ? styles.fullHeight : styles.compact, animatedStyle],
    [showTags, animatedStyle],
  )

  return (
    <Animated.View entering={entering} exiting={exiting}>
      <Link href={href} push asChild onPress={lightHaptic}>
        <Pressable
          onPressIn={onPressIn}
          onPressOut={onPressOut}
          onLongPress={handleLongPress}
          accessibilityRole="button"
          accessibilityLabel={title}
        >
          <View ref={ref} collapsable={false}>
            <Animated.View style={containerStyle}>
              <Thumbnail
                url={recipe.thumbnail_url}
                size={showTags ? 'row' : COMPACT_THUMBNAIL_SIZE}
                radiusKey="control"
              />
              <View style={showTags ? styles.body : styles.compactBody}>
                <AppText variant={showTags ? 'cardTitle' : 'rowTitle'} numberOfLines={2}>
                  {title}
                </AppText>
                {meta ? (
                  <AppText variant={showTags ? 'meta' : 'tileMeta'} tone="textSecondary" numberOfLines={1}>
                    {meta}
                  </AppText>
                ) : null}
                {tagItems.length > 0 ? <PillRow key={tagItemsKey} items={tagItems} /> : null}
              </View>
              <FavouriteButton
                favourite={favourite}
                onToggle={handleToggleFavourite}
                accessibilityLabel={favouriteLabel}
                pop={popFavourite}
              />
              {showDivider ? <View style={styles.divider} /> : null}
            </Animated.View>
          </View>
        </Pressable>
      </Link>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: screenGutter,
  },
  fullHeight: { height: RECIPE_ROW_HEIGHT },
  compact: { height: RECIPE_ROW_COMPACT_HEIGHT, gap: COMPACT_GAP },
  body: { flex: 1, gap: space.xs },
  compactBody: { flex: 1, gap: COMPACT_BODY_GAP },
  divider: {
    position: 'absolute',
    left: screenGutter,
    right: screenGutter,
    bottom: 0,
    height: DIVIDER_WIDTH,
    backgroundColor: palette.dividerCard,
  },
})

export default memo(RecipeRow)
