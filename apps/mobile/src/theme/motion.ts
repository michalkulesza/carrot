import { useCallback, useMemo } from 'react'
import {
  cancelAnimation,
  Easing,
  FadeIn,
  FadeInDown,
  FadeInUp,
  FadeOut,
  FadeOutUp,
  LinearTransition,
  ZoomIn,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
  type EntryExitAnimationFunction,
} from 'react-native-reanimated'

export const enterFade = FadeInDown.duration(250)
export const exitFade = FadeOut.duration(160)
export const cardEnterFromTop = FadeInUp.duration(250)
export const cardExitToTop = FadeOutUp.duration(200)
export const fadeIn = FadeIn.duration(220)
export const layout = LinearTransition.duration(200)

export const settleSpring = { damping: 24, stiffness: 240, mass: 1 }

const ROW_EXIT_TIMING = { duration: 220, easing: Easing.out(Easing.cubic) }

export const rowEnter = FadeInDown.springify().damping(settleSpring.damping).stiffness(settleSpring.stiffness)
export const rowLayout = LinearTransition.springify().damping(settleSpring.damping).stiffness(settleSpring.stiffness)

export const rowExit: EntryExitAnimationFunction = () => {
  'worklet'
  return {
    initialValues: { opacity: 1, transform: [{ scale: 1 }] },
    animations: {
      opacity: withTiming(0, ROW_EXIT_TIMING),
      transform: [{ scale: withTiming(0.94, ROW_EXIT_TIMING) }],
    },
  }
}

export const popIn = ZoomIn.springify().damping(settleSpring.damping).stiffness(settleSpring.stiffness)

const CALM_EASING = Easing.out(Easing.cubic)

export const listEnter = FadeIn.duration(200)
export const listLayout = LinearTransition.duration(200).easing(CALM_EASING)

export const calmTiming = { duration: 200, easing: CALM_EASING }

// A fixed-duration ease-out: gorhom's default spring (and an over-damped one) crawls for ~1s before settling.
export const sheetTiming = { duration: 280, easing: CALM_EASING }

// Fast exit when another sheet replaces this one, so the old card is gone before the new one is mostly up.
export const sheetSwitchTiming = { duration: 140, easing: Easing.in(Easing.quad) }

export const PRESS_OPACITY = 0.65

const PRESS_TIMING = { duration: 90, easing: Easing.out(Easing.quad) }

export const useMotion = () => {
  const reduceMotion = useReducedMotion()

  return useMemo(
    () =>
      reduceMotion
        ? {
            entering: undefined,
            fade: undefined,
            exiting: undefined,
            cardEntering: undefined,
            cardExiting: undefined,
            layout: undefined,
            rowEntering: undefined,
            rowExiting: undefined,
            rowLayout: undefined,
            pop: undefined,
            listEntering: undefined,
            listLayout: undefined,
          }
        : {
            entering: enterFade,
            fade: fadeIn,
            exiting: exitFade,
            cardEntering: cardEnterFromTop,
            cardExiting: cardExitToTop,
            layout,
            rowEntering: rowEnter,
            rowExiting: rowExit,
            rowLayout,
            pop: popIn,
            listEntering: listEnter,
            listLayout,
          },
    [reduceMotion],
  )
}

export const usePressDim = (baseOpacity = 1) => {
  const pressed = useSharedValue(0)

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: baseOpacity * (1 - pressed.value * (1 - PRESS_OPACITY)),
  }))

  const onPressIn = useCallback(() => {
    pressed.value = withTiming(1, PRESS_TIMING)
  }, [pressed])

  const onPressOut = useCallback(() => {
    pressed.value = withTiming(0, PRESS_TIMING)
  }, [pressed])

  const resetPress = useCallback(() => {
    cancelAnimation(pressed)
    pressed.value = 0
  }, [pressed])

  return { animatedStyle, onPressIn, onPressOut, resetPress }
}

export const expandTiming = { duration: 260, easing: Easing.out(Easing.cubic) }

export const settleEasing = Easing.bezierFn(0.2, 0.8, 0.2, 1)
