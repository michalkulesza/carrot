import { useEffect, type ReactNode } from 'react'
import type { StyleProp, ViewStyle } from 'react-native'
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated'

const DIMMED_OPACITY = 0.4
const DIM_DURATION_MS = 150

interface DimmedWhileEditingProps {
  active: boolean
  children: ReactNode
  style?: StyleProp<ViewStyle>
}

// Keeps read-only content in place while editing: dimmed, not interactive, hidden from screen readers.
const DimmedWhileEditing = ({ active, children, style }: DimmedWhileEditingProps) => {
  const reduceMotion = useReducedMotion()
  const opacity = useSharedValue(active ? DIMMED_OPACITY : 1)

  useEffect(() => {
    const target = active ? DIMMED_OPACITY : 1
    opacity.value = reduceMotion ? target : withTiming(target, { duration: DIM_DURATION_MS })
  }, [active, reduceMotion, opacity])

  const animatedStyle = useAnimatedStyle(() => ({ opacity: opacity.value }))

  return (
    <Animated.View
      style={style ? [style, animatedStyle] : animatedStyle}
      pointerEvents={active ? 'none' : 'auto'}
      accessibilityElementsHidden={active}
      importantForAccessibility={active ? 'no-hide-descendants' : 'auto'}
    >
      {children}
    </Animated.View>
  )
}

export default DimmedWhileEditing
