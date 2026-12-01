import { memo, useCallback, useEffect, useState } from 'react'
import { type LayoutChangeEvent, StyleSheet, View, type TextLayoutEvent } from 'react-native'
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated'
import { useTranslation } from 'react-i18next'
import { expandTiming, space, typography } from '../../theme'
import AppText from './AppText'
import Button from './Button'

interface ExpandableTextProps {
  text: string
  collapsedLines?: number
  selectable?: boolean
}

const ExpandableText = ({ text, collapsedLines = 6, selectable = false }: ExpandableTextProps) => {
  const { t } = useTranslation()
  const reduceMotion = useReducedMotion()
  const [expanded, setExpanded] = useState(false)
  const [overflowing, setOverflowing] = useState(false)
  const collapsedHeight = collapsedLines * typography.bodyLarge.lineHeight!
  const progress = useSharedValue(0)
  const fullHeight = useSharedValue(collapsedHeight)

  useEffect(() => {
    const target = expanded ? 1 : 0
    progress.value = reduceMotion ? target : withTiming(target, expandTiming)
  }, [expanded, progress, reduceMotion])

  const clipStyle = useAnimatedStyle(() => ({
    maxHeight: collapsedHeight + progress.value * Math.max(fullHeight.value - collapsedHeight, 0),
  }))

  const handleTextLayout = useCallback(
    (event: TextLayoutEvent) => setOverflowing(event.nativeEvent.lines.length > collapsedLines),
    [collapsedLines],
  )

  const handleLayout = useCallback(
    (event: LayoutChangeEvent) => {
      fullHeight.value = event.nativeEvent.layout.height
    },
    [fullHeight],
  )

  const handleToggle = useCallback(() => setExpanded((prev) => !prev), [])

  const toggleLabel = expanded ? t('common.showLess') : t('common.showMore')

  return (
    <View style={styles.container}>
      <Animated.View style={[styles.clip, clipStyle]}>
        <AppText variant="bodyLarge" selectable={selectable} onTextLayout={handleTextLayout} onLayout={handleLayout}>
          {text}
        </AppText>
      </Animated.View>
      {overflowing ? (
        <View style={styles.toggle}>
          <Button variant="text" size="sm" label={toggleLabel} expanded={expanded} onPress={handleToggle} />
        </View>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  container: { gap: space.xs },
  clip: { overflow: 'hidden' },
  toggle: { alignSelf: 'flex-start' },
})

export default memo(ExpandableText)
