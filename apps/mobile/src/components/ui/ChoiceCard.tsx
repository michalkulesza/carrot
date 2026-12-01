import { memo, useCallback, useEffect, useMemo } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import { calmTiming, palette, radius, space, typography, usePressScale } from '../../theme'
import { selectionHaptic } from './haptics'

interface ChoiceCardProps {
  title: string
  subtitle: string
  selected: boolean
  onPress: () => void
}

const MIN_HEIGHT = 76
const BORDER_WIDTH = 1.5

const ChoiceCard = ({ title, subtitle, selected, onPress }: ChoiceCardProps) => {
  const { animatedStyle, onPressIn, onPressOut } = usePressScale()
  const selection = useSharedValue(selected ? 1 : 0)

  useEffect(() => {
    selection.value = withTiming(selected ? 1 : 0, calmTiming)
  }, [selected, selection])

  const selectedLayerStyle = useAnimatedStyle(() => ({ opacity: selection.value }))

  const handlePress = useCallback(() => {
    selectionHaptic()
    onPress()
  }, [onPress])

  const accessibilityState = useMemo(() => ({ checked: selected }), [selected])
  const cardStyle = useMemo(() => [styles.card, animatedStyle], [animatedStyle])

  return (
    <Pressable
      onPress={handlePress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      accessibilityRole="radio"
      accessibilityState={accessibilityState}
      accessibilityLabel={`${title}. ${subtitle}`}
      style={styles.pressable}
    >
      <Animated.View style={cardStyle}>
        <Animated.View pointerEvents="none" style={[styles.selectedLayer, selectedLayerStyle]} />
        <View style={styles.text}>
          <Text style={[styles.title, { color: palette.glassInk }]} numberOfLines={1}>
            {title}
          </Text>
          <Text style={[typography.tileMeta, { color: palette.glassTextSecondary }]} numberOfLines={2}>
            {subtitle}
          </Text>
        </View>
      </Animated.View>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  pressable: { flex: 1 },
  card: {
    flex: 1,
    minHeight: MIN_HEIGHT,
    borderRadius: radius.option,
    borderWidth: BORDER_WIDTH,
    borderColor: palette.glassChoiceBorder,
    backgroundColor: palette.glassChoiceFill,
    padding: space.md,
    justifyContent: 'center',
  },
  selectedLayer: {
    ...StyleSheet.absoluteFill,
    margin: -BORDER_WIDTH,
    borderRadius: radius.option,
    borderWidth: BORDER_WIDTH,
    borderColor: palette.glassAction,
    backgroundColor: palette.glassChoiceSelectedFill,
  },
  text: { gap: space.xs },
  title: { fontSize: 15, lineHeight: 20, fontWeight: '700' },
})

export default memo(ChoiceCard)
