import { memo, useCallback, useMemo } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import Animated from 'react-native-reanimated'
import type { ContextMenuAnchor } from '../ContextMenu'
import { useMeasuredAnchor } from '../../hooks/useMeasuredAnchor'
import AppText from './AppText'
import FavouriteButton from './FavouriteButton'
import Thumbnail from './Thumbnail'
import FrostedSurface from './FrostedSurface'
import { radius, space, usePressScale } from '../../theme'
import { lightHaptic } from './haptics'

interface RecipeTileProps {
  title: string
  meta?: string
  imageUrl: string | null
  size?: number
  isFavourite?: boolean
  favouriteLabel?: string
  onToggleFavourite?: () => void
  onPress?: () => void
  onLongPress?: (anchor: ContextMenuAnchor) => void
  uniformHeight?: boolean
  spacious?: boolean
  popFavourite?: boolean
  accessibilityLabel?: string
}

const TILE_SIZE = 148
const FAVOURITE_CIRCLE_SIZE = 40
const TITLE_LINE_HEIGHT = 20
const META_LINE_HEIGHT = 18
const SPACIOUS_TEXT_GAP = 2
const FAVOURITE_INSET = 6

const RecipeTile = ({
  title,
  meta,
  imageUrl,
  size = TILE_SIZE,
  isFavourite = false,
  favouriteLabel,
  onToggleFavourite,
  onPress,
  onLongPress,
  uniformHeight = false,
  spacious = false,
  popFavourite = true,
  accessibilityLabel,
}: RecipeTileProps) => {
  const { animatedStyle, onPressIn, onPressOut } = usePressScale()
  const { ref, measure: handleLongPress } = useMeasuredAnchor((anchor) => onLongPress?.(anchor))

  const containerStyle = useMemo(() => [{ width: size }, spacious ? styles.spaciousContainer : styles.container, animatedStyle],
    [size, spacious, animatedStyle],)
  const showFavourite = onToggleFavourite !== undefined && favouriteLabel !== undefined

  const content = (
    <Animated.View style={containerStyle}>
      <View>
        <Thumbnail url={imageUrl} size={size} radiusKey="card" />
        {showFavourite ? (
          <View style={styles.favouriteCircle}>
            <FrostedSurface />
            <FavouriteButton
              favourite={isFavourite}
              onToggle={onToggleFavourite}
              accessibilityLabel={favouriteLabel}
              pop={popFavourite}
              variant="overlay"
            />
          </View>
        ) : null}
      </View>
      <View style={spacious ? styles.spaciousText : styles.text}>
        <AppText variant="tileTitle" numberOfLines={2} style={uniformHeight ? styles.uniformTitle : undefined}>
          {title}
        </AppText>
        {meta || uniformHeight ? (
          <AppText variant="tileMeta" tone="textTertiary" numberOfLines={1} style={uniformHeight ? styles.uniformMeta : undefined}>
            {meta}
          </AppText>
        ) : null}
      </View>
    </Animated.View>
  )

  const handlePress = useCallback(() => {
    lightHaptic()
    onPress?.()
  }, [onPress])

  if (!onPress) {
    return (
      <View accessible accessibilityLabel={accessibilityLabel ?? title}>
        {content}
      </View>
    )
  }

  return (
    <Pressable
      ref={ref}
      collapsable={false}
      onPress={handlePress}
      onLongPress={onLongPress ? handleLongPress : undefined}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
    >
      {content}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  container: { gap: space.xs },
  spaciousContainer: { gap: space.sm },
  text: { gap: space.xs },
  spaciousText: { gap: SPACIOUS_TEXT_GAP },
  uniformTitle: { minHeight: TITLE_LINE_HEIGHT * 2 },
  uniformMeta: { minHeight: META_LINE_HEIGHT },
  favouriteCircle: {
    position: 'absolute',
    top: FAVOURITE_INSET,
    right: FAVOURITE_INSET,
    width: FAVOURITE_CIRCLE_SIZE,
    height: FAVOURITE_CIRCLE_SIZE,
    borderRadius: radius.round,
    alignItems: 'center',
    justifyContent: 'center',
  },
})

export default memo(RecipeTile)
