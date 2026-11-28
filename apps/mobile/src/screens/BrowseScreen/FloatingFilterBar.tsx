import { memo, useMemo } from 'react'
import { StyleSheet } from 'react-native'
import Animated, { useAnimatedStyle, useReducedMotion, type SharedValue } from 'react-native-reanimated'
import FilterRows, { type FilterRowsProps } from './FilterRows'

interface FloatingFilterBarProps extends Omit<FilterRowsProps, 'variant'> {
  top: number
  height: number
  progress: SharedValue<number>
  interactive: boolean
}

const FloatingFilterBar = ({ top, height, progress, interactive, ...rowsProps }: FloatingFilterBarProps) => {
  const reduceMotion = useReducedMotion()

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: reduceMotion ? 0 : (progress.value - 1) * height }],
  }))
  const barStyle = useMemo(() => [styles.bar, { top }, animatedStyle], [top, animatedStyle])

  return (
    <Animated.View
      style={barStyle}
      pointerEvents={interactive ? 'box-none' : 'none'}
      accessibilityElementsHidden={!interactive}
      importantForAccessibility={interactive ? 'auto' : 'no-hide-descendants'}
    >
      <FilterRows variant="mini" {...rowsProps} />
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  bar: { position: 'absolute', left: 0, right: 0 },
})

export default memo(FloatingFilterBar)
