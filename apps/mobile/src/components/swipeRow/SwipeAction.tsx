import { memo, useEffect, useMemo } from 'react'
import { Pressable, StyleSheet } from 'react-native'
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated'
import { SymbolView, type SFSymbol } from 'expo-symbols'
import { SWIPE_ACTION_WIDTH } from './useSwipeAction'

const TILE_WIDTH = 60
const TILE_INSET_Y = 7
const TILE_INSET_END = 7
const TILE_RADIUS = 16
const ICON_SIZE = 20
const FADE_DISTANCE = 52
const MIN_SCALE = 0.85

interface SwipeActionProps {
  label: string
  icon: SFSymbol
  tint: string
  fill: string
  translation: SharedValue<number>
  armed: SharedValue<boolean>
  onBindTranslation: (translation: SharedValue<number>) => void
  onPress: () => void
}

// Rounded tile pinned to the trailing edge of the revealed area; it fades and grows with the drag, and while the
// action is armed it stretches left to fill the space the row has vacated.
const SwipeAction = ({ label, icon, tint, fill, translation, armed, onBindTranslation, onPress }: SwipeActionProps) => {
  useEffect(() => onBindTranslation(translation), [translation, onBindTranslation])

  const areaStyle = useAnimatedStyle(() => ({
    width: armed.value ? Math.max(SWIPE_ACTION_WIDTH, -translation.value) : SWIPE_ACTION_WIDTH,
  }), [armed, translation])
  const tileStyle = useAnimatedStyle(() => {
    const drag = -translation.value

    return {
      width: armed.value ? Math.max(TILE_WIDTH, drag - TILE_INSET_END - TILE_INSET_Y) : TILE_WIDTH,
      opacity: Math.min(1, drag / FADE_DISTANCE),
      transform: [{ scale: MIN_SCALE + Math.min(1, drag / SWIPE_ACTION_WIDTH) * (1 - MIN_SCALE) }],
    }
  }, [armed, translation])
  const areaStyles = useMemo(() => [styles.area, areaStyle], [areaStyle])
  const tileStyles = useMemo(() => [styles.tile, { backgroundColor: fill }, tileStyle], [fill, tileStyle])

  return (
    <Animated.View style={areaStyles}>
      <Animated.View style={tileStyles}>
        <Pressable style={styles.hit} onPress={onPress} accessibilityRole="button" accessibilityLabel={label}>
          <SymbolView name={icon} size={ICON_SIZE} weight="semibold" tintColor={tint} />
        </Pressable>
      </Animated.View>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  area: { flexDirection: 'row', justifyContent: 'flex-end', paddingVertical: TILE_INSET_Y, paddingRight: TILE_INSET_END },
  tile: { borderRadius: TILE_RADIUS, overflow: 'hidden' },
  hit: { flex: 1, alignItems: 'center', justifyContent: 'center' },
})

export default memo(SwipeAction)
