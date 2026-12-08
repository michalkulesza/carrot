import { memo, useEffect, useMemo } from 'react'
import { Pressable, StyleSheet } from 'react-native'
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated'
import { SymbolView, type SFSymbol } from 'expo-symbols'
import { AppText } from '../ui'
import { radius, space } from '../../theme'
import { SWIPE_ACTION_WIDTH } from './useSwipeAction'

const TILE_WIDTH = 60
const TILE_INSET_Y = 7
const TILE_INSET_END = 7
const TILE_RADIUS = 16
const ICON_SIZE = 20
const FADE_DISTANCE = 52
const MIN_SCALE = 0.85
const CAPTION_ICON_SIZE = 16
const CAPTION_FONT_SIZE = 12.5

interface SwipeActionProps {
  // Accessibility label for the tile.
  label: string
  icon: SFSymbol
  tint: string
  fill: string
  // Visible text under the icon. Switches to the captioned layout: a tile set apart from the sliding row with a left
  // gap, always fully opaque, that fills the whole revealed area.
  caption?: string
  // Width of the revealed area; defaults to SWIPE_ACTION_WIDTH. Pass the same value as useSwipeAction's actionWidth.
  width?: number
  translation: SharedValue<number>
  armed: SharedValue<boolean>
  onBindTranslation: (translation: SharedValue<number>) => void
  onPress: () => void
}

// Rounded tile pinned to the trailing edge of the revealed area; it fades and grows with the drag, and while the
// action is armed it stretches left to fill the space the row has vacated.
const SwipeAction = ({
  label,
  icon,
  tint,
  fill,
  caption,
  width = SWIPE_ACTION_WIDTH,
  translation,
  armed,
  onBindTranslation,
  onPress,
}: SwipeActionProps) => {
  useEffect(() => onBindTranslation(translation), [translation, onBindTranslation])

  const captioned = caption !== undefined
  const areaStyle = useAnimatedStyle(() => ({
    width: armed.value ? Math.max(width, -translation.value) : width,
  }), [armed, translation, width])
  const tileStyle = useAnimatedStyle(() => {
    if (captioned) return {}

    const drag = -translation.value

    return {
      width: armed.value ? Math.max(TILE_WIDTH, drag - TILE_INSET_END - TILE_INSET_Y) : TILE_WIDTH,
      opacity: Math.min(1, drag / FADE_DISTANCE),
      transform: [{ scale: MIN_SCALE + Math.min(1, drag / SWIPE_ACTION_WIDTH) * (1 - MIN_SCALE) }],
    }
  }, [armed, translation, captioned])
  const areaStyles = useMemo(
    () => [captioned ? styles.captionedArea : styles.area, areaStyle],
    [captioned, areaStyle],
  )
  const tileStyles = useMemo(
    () => [captioned ? styles.captionedTile : styles.tile, { backgroundColor: fill }, tileStyle],
    [captioned, fill, tileStyle],
  )

  return (
    <Animated.View style={areaStyles}>
      <Animated.View style={tileStyles}>
        <Pressable
          style={captioned ? styles.captionedHit : styles.hit}
          onPress={onPress}
          accessibilityRole="button"
          accessibilityLabel={label}
        >
          <SymbolView name={icon} size={captioned ? CAPTION_ICON_SIZE : ICON_SIZE} weight="semibold" tintColor={tint} />
          {captioned ? (
            <AppText variant="badge" tone="error" style={styles.caption}>{caption}</AppText>
          ) : null}
        </Pressable>
      </Animated.View>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  area: { flexDirection: 'row', justifyContent: 'flex-end', paddingVertical: TILE_INSET_Y, paddingRight: TILE_INSET_END },
  tile: { borderRadius: TILE_RADIUS, overflow: 'hidden' },
  hit: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  captionedArea: { flexDirection: 'row', paddingLeft: space.sm, overflow: 'hidden' },
  captionedTile: { flex: 1, borderRadius: radius.card },
  captionedHit: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.xs },
  caption: { fontSize: CAPTION_FONT_SIZE },
})

export default memo(SwipeAction)
