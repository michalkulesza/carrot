import { useCallback, useEffect, useState } from 'react'
import { Platform } from 'react-native'
import {
  runOnJS,
  useAnimatedReaction,
  useAnimatedScrollHandler,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { computeNextVisibility } from '@carrot/shared/browse/quickReturn'
import { FLOATING_BAR_DEAD_ZONE, FLOATING_BAR_DURATION, getRestingOffset } from './helpers'

interface UseQuickReturnFiltersParams {
  restingInset: number
  bottomInset: number
  staticHeight: number
}

export const useQuickReturnFilters = ({ restingInset, bottomInset, staticHeight }: UseQuickReturnFiltersParams) => {
  const reduceMotion = useReducedMotion()
  const [interactive, setInteractive] = useState(false)
  const restingOffsetValue = useSharedValue(getRestingOffset(restingInset))
  const bottomValue = useSharedValue(Platform.OS === 'ios' ? bottomInset : 0)
  const staticValue = useSharedValue(staticHeight)
  const scrollDistance = useSharedValue(0)
  const maxScrollDistance = useSharedValue(0)
  const visible = useSharedValue(false)
  const anchor = useSharedValue(-1)
  const locked = useSharedValue(false)

  useEffect(() => {
    restingOffsetValue.value = getRestingOffset(restingInset)
    bottomValue.value = Platform.OS === 'ios' ? bottomInset : 0
    staticValue.value = staticHeight
  }, [restingInset, bottomInset, staticHeight, restingOffsetValue, bottomValue, staticValue])

  const reset = useCallback(() => {
    visible.value = false
    anchor.value = -1
    setInteractive(false)
  }, [visible, anchor])

  const progress = useDerivedValue<number>(() =>
    withTiming(visible.value ? 1 : 0, { duration: reduceMotion ? 0 : FLOATING_BAR_DURATION }),
  )

  const evaluateVisibility = () => {
    'worklet'
    const next = computeNextVisibility({
      distance: scrollDistance.value,
      maxDistance: maxScrollDistance.value,
      staticHeight: staticValue.value,
      anchor: anchor.value,
      visible: visible.value,
      deadZone: FLOATING_BAR_DEAD_ZONE,
    })

    anchor.value = next.anchor

    if (next.visible !== visible.value) {
      visible.value = next.visible
      runOnJS(setInteractive)(next.visible)
    }
  }

  const onScroll = useAnimatedScrollHandler((event) => {
    scrollDistance.value = event.contentOffset.y - restingOffsetValue.value
    maxScrollDistance.value =
      event.contentSize.height - event.layoutMeasurement.height - restingOffsetValue.value + bottomValue.value

    if (locked.value) return

    evaluateVisibility()
  })

  useAnimatedReaction(
    () => locked.value,
    (isLocked, wasLocked) => {
      if (!isLocked && wasLocked) evaluateVisibility()
    },
  )

  const setLocked = useCallback(
    (value: boolean) => {
      locked.value = value
    },
    [locked],
  )

  return { onScroll, scrollDistance, progress, interactive, setLocked, reset }
}
