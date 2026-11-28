import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import type { FlatList } from 'react-native'
import {
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated'
import { analytics } from '@carrot/shared/analytics'
import { RECIPE_ROW_COMPACT_HEIGHT } from '../../components/ui'
import { lightHaptic } from '../../components/ui/haptics'
import { readBrowseView, writeBrowseView, DEFAULT_BROWSE_VIEW, type BrowseView } from '../../storage/browseView'
import { getRestingOffset, mapScrollDistanceBetweenViews, type BrowseListItem } from './helpers'

const FADE_OUT_MS = 120
const FADE_IN_MS = 180

interface UseBrowseViewParams {
  listRef: RefObject<FlatList<BrowseListItem> | null>
  scrollDistance: SharedValue<number>
  headerSpace: number
  restingInset: number
  gridRowHeight: number
}

export const useBrowseView = ({ listRef, scrollDistance, headerSpace, restingInset, gridRowHeight }: UseBrowseViewParams) => {
  const reduceMotion = useReducedMotion()
  const [view, setView] = useState<BrowseView>(DEFAULT_BROWSE_VIEW)
  const [viewReady, setViewReady] = useState(false)
  const opacity = useSharedValue(1)
  const switchingRef = useRef(false)
  const pendingDistanceRef = useRef<number | null>(null)

  useEffect(() => {
    let cancelled = false
    void readBrowseView().then((stored) => {
      if (cancelled) return
      setView(stored)
      setViewReady(true)
    })

    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (pendingDistanceRef.current === null) return

    const distance = pendingDistanceRef.current
    pendingDistanceRef.current = null
    const frame = requestAnimationFrame(() => {
      listRef.current?.scrollToOffset({ offset: distance + getRestingOffset(restingInset), animated: false })
      opacity.value = withTiming(1, { duration: reduceMotion ? 0 : FADE_IN_MS })
      switchingRef.current = false
    })

    return () => cancelAnimationFrame(frame)
  }, [view, listRef, opacity, reduceMotion, restingInset])

  const commitView = useCallback(
    (next: BrowseView, from: BrowseView) => {
      pendingDistanceRef.current = mapScrollDistanceBetweenViews({
        distance: Math.max(0, scrollDistance.value),
        headerSpace,
        from,
        listRowHeight: RECIPE_ROW_COMPACT_HEIGHT,
        gridRowHeight,
      })
      setView(next)
      void writeBrowseView(next)
      analytics.track('browse_view_toggled', { view: next })
    },
    [scrollDistance, headerSpace, gridRowHeight],
  )

  const toggleView = useCallback(() => {
    if (switchingRef.current) return

    switchingRef.current = true
    lightHaptic()
    const from = view
    const next: BrowseView = view === 'list' ? 'grid' : 'list'
    const handleFadedOut = (finished?: boolean) => {
      if (finished) commitView(next, from)
      else switchingRef.current = false
    }

    opacity.value = withTiming(0, { duration: reduceMotion ? 0 : FADE_OUT_MS }, (finished) => {
      runOnJS(handleFadedOut)(finished)
    })
  }, [view, commitView, opacity, reduceMotion])

  const fadeStyle = useAnimatedStyle(() => ({ opacity: opacity.value }))

  return { view, viewReady, toggleView, fadeStyle }
}
