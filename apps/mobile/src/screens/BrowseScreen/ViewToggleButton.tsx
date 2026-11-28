import { memo, useCallback, useEffect } from 'react'
import { Pressable, StyleSheet } from 'react-native'
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated'
import { SymbolView } from 'expo-symbols'
import FrostedSurface from '../../components/ui/FrostedSurface'
import { calmTiming, palette, radius, usePressScale } from '../../theme'
import type { BrowseView } from '../../storage/browseView'

interface ViewToggleButtonProps {
  view: BrowseView
  onPress: () => void
  accessibilityLabel: string
}

const SIZE = 40
const ICON_SIZE = 20
const HIT_SLOP = { top: 2, bottom: 2, left: 2, right: 2 }

const ViewToggleButton = ({ view, onPress, accessibilityLabel }: ViewToggleButtonProps) => {
  const reduceMotion = useReducedMotion()
  const { animatedStyle: pressStyle, onPressIn, onPressOut } = usePressScale()
  const iconScale = useSharedValue(1)

  useEffect(() => {
    if (reduceMotion) return

    iconScale.value = 0
    iconScale.value = withTiming(1, calmTiming)
  }, [view, reduceMotion, iconScale])

  const iconStyle = useAnimatedStyle(() => ({ transform: [{ scale: iconScale.value }] }))

  const handlePress = useCallback(() => onPress(), [onPress])

  return (
    <Pressable
      onPress={handlePress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      hitSlop={HIT_SLOP}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
    >
      <Animated.View style={[styles.circle, pressStyle]}>
        <FrostedSurface />
        <Animated.View style={iconStyle}>
          <SymbolView
            name={view === 'list' ? 'square.grid.2x2' : 'list.bullet'}
            size={ICON_SIZE}
            weight="semibold"
            tintColor={palette.ink}
          />
        </Animated.View>
      </Animated.View>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  circle: {
    width: SIZE,
    height: SIZE,
    borderRadius: radius.round,
    alignItems: 'center',
    justifyContent: 'center',
  },
})

export default memo(ViewToggleButton)
