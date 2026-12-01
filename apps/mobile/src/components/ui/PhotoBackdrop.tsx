import { memo, useCallback, useEffect, useMemo, useState } from 'react'
import { StyleSheet, useWindowDimensions, View } from 'react-native'
import Animated, {
  cancelAnimation,
  type SharedValue,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated'
import { Image, type ImageSource } from 'expo-image'
import { LinearGradient } from 'expo-linear-gradient'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { blurredScrim, landingScrim, palette, screenGutter, space } from '../../theme'

export type PhotoBackdropMode = 'landing' | 'blurred'

interface PhotoBackdropProps {
  photos: readonly ImageSource[]
  mode: PhotoBackdropMode
}

const KEN_BURNS_DURATION = 16000
const KEN_BURNS_SCALE = 1.1
const KEN_BURNS_SHIFT_X = 0.02
const KEN_BURNS_SHIFT_Y = 0.015
const MODE_DURATION = 450
const BLUR_RADIUS = 6
const BLURRED_SCALE = 1.04
const SLIDE_DURATION = 6000
const SLIDE_FADE = 600
const BAR_HEIGHT = 3

const StoryBar = memo(({ state, progress }: { state: 'done' | 'active' | 'pending'; progress: SharedValue<number> }) => {
  const fillStyle = useAnimatedStyle(() => ({ width: `${(state === 'active' ? progress.value : state === 'done' ? 1 : 0) * 100}%` }))

  return (
    <View style={styles.bar}>
      <Animated.View style={[styles.barFill, fillStyle]} />
    </View>
  )
})

const PhotoBackdrop = ({ photos, mode }: PhotoBackdropProps) => {
  const { width, height } = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const reduceMotion = useReducedMotion()
  const [slide, setSlide] = useState(0)
  const kenBurns = useSharedValue(0)
  const blurred = useSharedValue(mode === 'blurred' ? 1 : 0)
  const slideProgress = useSharedValue(0)
  const isBlurred = mode === 'blurred'
  const slideshow = photos.length > 1

  useEffect(() => {
    blurred.value = withTiming(isBlurred ? 1 : 0, { duration: reduceMotion ? 0 : MODE_DURATION })
  }, [isBlurred, reduceMotion, blurred])

  useEffect(() => {
    if (reduceMotion) return undefined

    if (!isBlurred) {
      kenBurns.value = withRepeat(
        withTiming(1, { duration: KEN_BURNS_DURATION, easing: Easing.inOut(Easing.ease) }),
        -1,
        true,
      )

      return () => cancelAnimation(kenBurns)
    }

    const timer = setTimeout(() => cancelAnimation(kenBurns), MODE_DURATION)

    return () => clearTimeout(timer)
  }, [isBlurred, reduceMotion, kenBurns])

  const advanceSlide = useCallback(() => setSlide((current) => (current + 1) % photos.length), [photos.length])

  useEffect(() => {
    if (!slideshow || reduceMotion) return undefined

    slideProgress.value = 0
    slideProgress.value = withTiming(1, { duration: SLIDE_DURATION, easing: Easing.linear })
    const timer = setTimeout(advanceSlide, SLIDE_DURATION)

    return () => {
      clearTimeout(timer)
      cancelAnimation(slideProgress)
    }
  }, [slide, slideshow, reduceMotion, advanceSlide, slideProgress])

  const sharpStyle = useAnimatedStyle(() => ({
    opacity: 1 - blurred.value,
    transform: [
      { translateX: -kenBurns.value * KEN_BURNS_SHIFT_X * width },
      { translateY: -kenBurns.value * KEN_BURNS_SHIFT_Y * height },
      { scale: 1 + kenBurns.value * (KEN_BURNS_SCALE - 1) },
    ],
  }))
  const blurredStyle = useAnimatedStyle(() => ({ opacity: blurred.value }))
  const landingScrimStyle = useAnimatedStyle(() => ({ opacity: 1 - blurred.value }))

  const source = photos[slide]
  const barIndexes = useMemo(() => photos.map((_, index) => index), [photos])
  const barsStyle = useMemo(() => [styles.bars, { top: insets.top + space.sm }], [insets.top])

  return (
    <View style={styles.root} pointerEvents="none">
      <Animated.View style={[StyleSheet.absoluteFill, sharpStyle]}>
        <Image source={source} style={StyleSheet.absoluteFill} contentFit="cover" transition={SLIDE_FADE} />
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, styles.blurredLayer, blurredStyle]}>
        <Image
          source={source}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          blurRadius={BLUR_RADIUS}
          transition={SLIDE_FADE}
        />
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, landingScrimStyle]}>
        <LinearGradient
          style={StyleSheet.absoluteFill}
          colors={landingScrim.colors}
          locations={landingScrim.locations}
        />
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, blurredStyle]}>
        <LinearGradient
          style={StyleSheet.absoluteFill}
          colors={blurredScrim.colors}
          locations={blurredScrim.locations}
        />
      </Animated.View>
      {slideshow ? (
        <View style={barsStyle}>
          {barIndexes.map((index) => (
            <StoryBar
              key={index}
              state={index < slide ? 'done' : index === slide ? 'active' : 'pending'}
              progress={slideProgress}
            />
          ))}
        </View>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
  blurredLayer: { transform: [{ scale: BLURRED_SCALE }] },
  bars: { position: 'absolute', left: screenGutter, right: screenGutter, flexDirection: 'row', gap: space.xs },
  bar: { flex: 1, height: BAR_HEIGHT, borderRadius: BAR_HEIGHT / 2, overflow: 'hidden', backgroundColor: palette.glassControl },
  barFill: { height: BAR_HEIGHT, backgroundColor: palette.onImage },
})

export default memo(PhotoBackdrop)
