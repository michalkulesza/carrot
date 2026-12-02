import { memo, useCallback, useEffect, useMemo } from 'react'
import { LayoutChangeEvent, Pressable, StyleSheet, Text, View } from 'react-native'
import Animated, {
  SharedValue,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { palette, radius, typography } from '../../theme'
import { selectionHaptic } from './haptics'

export interface SegmentedControlOption<T extends string> {
  value: T
  label: string
  count?: number
}

type SegmentedControlSize = 'md' | 'sm'

interface SegmentedControlProps<T extends string> {
  options: SegmentedControlOption<T>[]
  value: T
  onChange: (value: T) => void
  progress?: SharedValue<number>
  size?: SegmentedControlSize
}

const TRACK_PADDING = 3
const SEGMENT_MIN_HEIGHTS: Record<SegmentedControlSize, number> = { md: 38, sm: 32 }
const SLIDE_MS = 200
const COUNT_OPACITY = 0.55

const SegmentedControl = <T extends string>({ options, value, onChange, progress, size = 'md' }: SegmentedControlProps<T>) => {
  const reduceMotion = useReducedMotion()
  const trackWidth = useSharedValue(0)
  const selectedIndex = Math.max(0, options.findIndex((option) => option.value === value))
  const ownProgress = useSharedValue(selectedIndex)
  const activeProgress = progress ?? ownProgress
  const segmentCount = options.length
  const segmentMinHeight = SEGMENT_MIN_HEIGHTS[size]

  useEffect(() => {
    if (progress) return

    ownProgress.value = reduceMotion ? selectedIndex : withTiming(selectedIndex, { duration: SLIDE_MS })
  }, [progress, ownProgress, selectedIndex, reduceMotion])

  // Width lives in a shared value so the indicator re-renders on layout even when the selection never changes.
  const handleLayout = useCallback(
    (event: LayoutChangeEvent) => {
      trackWidth.value = event.nativeEvent.layout.width
    },
    [trackWidth],
  )

  const indicatorStyle = useAnimatedStyle(() => {
    const segmentWidth = Math.max(0, (trackWidth.value - TRACK_PADDING * 2) / segmentCount)

    return {
      opacity: segmentWidth > 0 ? 1 : 0,
      width: segmentWidth,
      transform: [{ translateX: activeProgress.value * segmentWidth }],
    }
  })

  const indicatorStyles = useMemo(() => [styles.indicator, indicatorStyle], [indicatorStyle])

  return (
    <View style={styles.track} onLayout={handleLayout} accessibilityRole="tablist">
      <Animated.View style={indicatorStyles} pointerEvents="none" />
      {options.map((option) => (
        <Segment
          key={option.value}
          option={option}
          selected={option.value === value}
          minHeight={segmentMinHeight}
          onSelect={onChange}
        />
      ))}
    </View>
  )
}

interface SegmentProps<T extends string> {
  option: SegmentedControlOption<T>
  selected: boolean
  minHeight: number
  onSelect: (value: T) => void
}

const Segment = <T extends string>({ option, selected, minHeight, onSelect }: SegmentProps<T>) => {
  const handlePress = useCallback(() => {
    if (selected) return

    selectionHaptic()
    onSelect(option.value)
  }, [selected, onSelect, option.value])

  const accessibilityState = useMemo(() => ({ selected }), [selected])
  const color = selected ? palette.ink : palette.textSecondary
  const segmentStyle = useMemo(
    () => [styles.segment, { minHeight }],
    [minHeight],
  )

  return (
    <Pressable
      style={segmentStyle}
      onPress={handlePress}
      accessibilityRole="tab"
      accessibilityState={accessibilityState}
    >
      <Text style={[typography.button, styles.label, { color }]} numberOfLines={2}>
        {option.label}
      </Text>
      {option.count === undefined ? null : (
        <Text style={[typography.button, styles.count, { color }]}>{option.count}</Text>
      )}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    padding: TRACK_PADDING,
    borderRadius: radius.control,
    backgroundColor: palette.control,
  },
  indicator: {
    position: 'absolute',
    top: TRACK_PADDING,
    bottom: TRACK_PADDING,
    left: TRACK_PADDING,
    borderRadius: 11,
    backgroundColor: palette.background,
    shadowColor: palette.shadowSoft,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 1,
    shadowRadius: 3,
  },
  segment: {
    flex: 1,
    borderRadius: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 4,
  },
  label: { flexShrink: 1, textAlign: 'center' },
  count: { fontWeight: '500', opacity: COUNT_OPACITY },
})

export default memo(SegmentedControl) as typeof SegmentedControl
