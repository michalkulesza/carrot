import { Fragment, ReactElement, useMemo } from 'react'
import { StyleProp, StyleSheet, ViewStyle } from 'react-native'
import Animated from 'react-native-reanimated'
import { palette, useMotion } from '../../theme'

interface CardRowListProps<T> {
  items: T[]
  keyExtractor: (item: T, index: number) => string
  renderItem: (item: T, index: number) => ReactElement
  dividerStyle?: StyleProp<ViewStyle>
}

const CardRowList = <T,>({ items, keyExtractor, renderItem, dividerStyle }: CardRowListProps<T>) => {
  const { rowEntering, rowExiting, rowLayout } = useMotion()

  const dividerStyles = useMemo(() => [styles.divider, dividerStyle], [dividerStyle])
  const rows = useMemo(
    () =>
      items.map((item, index) => (
        <Animated.View key={keyExtractor(item, index)} entering={rowEntering} exiting={rowExiting} layout={rowLayout}>
          {index > 0 ? <Animated.View style={dividerStyles} /> : null}
          {renderItem(item, index)}
        </Animated.View>
      )),
    [items, keyExtractor, renderItem, rowEntering, rowExiting, rowLayout, dividerStyles],
  )

  return <Fragment>{rows}</Fragment>
}

const styles = StyleSheet.create({
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: palette.dividerCard },
})

export default CardRowList
