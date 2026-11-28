import { useEffect } from 'react'
import {
  useAnimatedScrollHandler,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { COLLAPSE_AT, EXPAND_AT } from './helpers'

const COLLAPSE_DURATION = 220

export const useCollapsingHeader = (restingInset: number) => {
  const reduceMotion = useReducedMotion()
  const insetValue = useSharedValue(restingInset)
  const collapsed = useSharedValue(false)
  const scrollDistance = useSharedValue(0)

  useEffect(() => {
    insetValue.value = restingInset
  }, [restingInset, insetValue])

  const progress = useDerivedValue<number>(() =>
    withTiming(collapsed.value ? 1 : 0, { duration: reduceMotion ? 0 : COLLAPSE_DURATION }),
  )

  const onScroll = useAnimatedScrollHandler((event) => {
    const distance = event.contentOffset.y + insetValue.value
    scrollDistance.value = distance

    if (!collapsed.value && distance > COLLAPSE_AT) collapsed.value = true
    else if (collapsed.value && distance < EXPAND_AT) collapsed.value = false
  })

  return { onScroll, progress, scrollDistance }
}
