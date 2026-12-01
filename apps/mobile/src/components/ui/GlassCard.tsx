import { memo, useEffect, useMemo, type ReactNode } from 'react'
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native'
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated'
import { BlurView } from 'expo-blur'
import { useResolvedColorScheme } from '../../context/ColorSchemeContext'
import { palette, radius, settleEasing, space, useMotion } from '../../theme'

interface GlassCardProps {
  children: ReactNode
  style?: StyleProp<ViewStyle>
}

const ENTRANCE_DURATION = 350
const ENTRANCE_OFFSET = 40
const BLUR_INTENSITY = 40
const PADDING_TOP = 24
const PADDING_SIDE = 20

const GlassCard = ({ children, style }: GlassCardProps) => {
  const colorScheme = useResolvedColorScheme()
  const reduceMotion = useReducedMotion()
  const { layout } = useMotion()
  const entrance = useSharedValue(reduceMotion ? 1 : 0)

  useEffect(() => {
    entrance.value = withTiming(1, { duration: reduceMotion ? 0 : ENTRANCE_DURATION, easing: settleEasing })
  }, [entrance, reduceMotion])

  const entranceStyle = useAnimatedStyle(() => ({
    opacity: entrance.value,
    transform: [{ translateY: (1 - entrance.value) * ENTRANCE_OFFSET }],
  }))

  const outerStyle = useMemo(() => [styles.outer, entranceStyle, style], [entranceStyle, style])

  return (
    <Animated.View style={outerStyle} layout={layout}>
      <View style={styles.clip} pointerEvents="none">
        <BlurView
          style={StyleSheet.absoluteFill}
          intensity={BLUR_INTENSITY}
          tint={colorScheme === 'dark' ? 'dark' : 'light'}
          blurMethod="dimezisBlurViewSdk31Plus"
        />
        <View style={[StyleSheet.absoluteFill, styles.fill]} />
        <View style={[StyleSheet.absoluteFill, styles.border]} />
      </View>
      <View style={styles.content}>{children}</View>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  outer: {
    borderRadius: radius.sheet,
    shadowColor: palette.glassShadow,
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.5,
    shadowRadius: 28,
  },
  clip: { ...StyleSheet.absoluteFill, borderRadius: radius.sheet, overflow: 'hidden' },
  fill: { backgroundColor: palette.glassCardFill },
  border: { borderRadius: radius.sheet, borderWidth: StyleSheet.hairlineWidth, borderColor: palette.glassBorder },
  content: {
    paddingTop: PADDING_TOP,
    paddingHorizontal: PADDING_SIDE,
    paddingBottom: PADDING_SIDE,
    gap: space.md,
  },
})

export default memo(GlassCard)
