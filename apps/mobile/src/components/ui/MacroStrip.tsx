import { memo, useCallback, useMemo, type ReactNode } from 'react'
import { LayoutChangeEvent, Pressable, StyleSheet, View } from 'react-native'
import { SymbolView } from 'expo-symbols'
import AppText from './AppText'
import { palette, radius, space } from '../../theme'

export interface MacroStripItem {
  key: string
  label: string
  value: string | null
  estimated?: boolean
  // Replaces the value text (e.g. an input in edit mode); the cell keeps the same box, gaps and label.
  valueNode?: ReactNode
}

interface MacroStripProps {
  items: MacroStripItem[]
  missingValue: string
  estimateAccessibilityLabel?: string
  onEstimatePress?: (index: number) => void
  onLayout?: (event: LayoutChangeEvent) => void
}

export const MACRO_STRIP_PADDING_X = space.xs

const MARKER_SIZE = 10
const MARKER_GAP = 2

interface MacroCellProps {
  item: MacroStripItem
  index: number
  missingValue: string
  estimateAccessibilityLabel?: string
  onEstimatePress?: (index: number) => void
}

const MacroCell = memo(({ item, index, missingValue, estimateAccessibilityLabel, onEstimatePress }: MacroCellProps) => {
  const cellStyle = useMemo(() => [styles.cell, index > 0 && styles.divider], [index])
  const display = item.value ?? missingValue
  const isEstimate = Boolean(item.estimated && item.value)

  const handlePress = useCallback(() => onEstimatePress?.(index), [index, onEstimatePress])

  const valueContent = item.valueNode ? (
    <View style={styles.valueNodeWrap}>{item.valueNode}</View>
  ) : (
    <View style={styles.valueWrap}>
      <AppText variant="cardTitle" tabular numberOfLines={1}>
        {display}
      </AppText>
      {isEstimate ? (
        <View style={styles.marker}>
          <SymbolView name="sparkle" size={MARKER_SIZE} tintColor={palette.action} />
        </View>
      ) : null}
    </View>
  )

  const content = (
    <>
      {valueContent}
      <AppText variant="tileMeta" tone="textSecondary" numberOfLines={1}>
        {item.label}
      </AppText>
    </>
  )

  if (item.valueNode) return <View style={cellStyle}>{content}</View>

  if (!isEstimate || !onEstimatePress) {
    return (
      <View style={cellStyle} accessible accessibilityLabel={`${item.label}: ${display}`}>
        {content}
      </View>
    )
  }

  const accessibilityLabel = [`${display} ${item.label}`, estimateAccessibilityLabel].filter(Boolean).join('. ')

  return (
    <Pressable style={cellStyle} onPress={handlePress} accessibilityRole="button" accessibilityLabel={accessibilityLabel}>
      {content}
    </Pressable>
  )
})

const MacroStrip = ({ items, missingValue, estimateAccessibilityLabel, onEstimatePress, onLayout }: MacroStripProps) => (
  <View style={styles.container} onLayout={onLayout}>
    {items.map((item, index) => (
      <MacroCell
        key={item.key}
        item={item}
        index={index}
        missingValue={missingValue}
        estimateAccessibilityLabel={estimateAccessibilityLabel}
        onEstimatePress={onEstimatePress}
      />
    ))}
  </View>
)

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    paddingVertical: space.md,
    paddingHorizontal: MACRO_STRIP_PADDING_X,
    borderRadius: radius.card,
    backgroundColor: palette.card,
  },
  cell: { flex: 1, alignItems: 'center', gap: 2, paddingHorizontal: 2 },
  divider: { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: palette.dividerStrong },
  valueWrap: { position: 'relative' },
  valueNodeWrap: { alignSelf: 'stretch' },
  marker: { position: 'absolute', right: -(MARKER_SIZE + MARKER_GAP), top: 1 },
})

export default memo(MacroStrip)
