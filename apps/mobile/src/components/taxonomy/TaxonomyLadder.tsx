import { memo, useMemo } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { TIME_BUCKETS, groupLabel } from '@carrot/shared/taxonomy'
import { palette, paletteTones, radius, space } from '../../theme'
import { useResolvedTone } from '../../hooks/useResolvedTone'
import { AppText } from '../ui'
import OptionCount from './OptionCount'
import {
  toOptionItem,
  useCheckedAccessibilityState,
  useOptionPressableStyle,
  type TaxonomyOptionProps,
  type TaxonomyOptionsProps,
} from './optionShared'
import { useOptionAccessibilityLabel, useOptionPress } from './useTaxonomyOption'

const RADIO_SIZE = 22
const DOT_SIZE = 10
const TRACK_HEIGHT = 6
const ROW_GAP = 14
const ROW_PADDING_HORIZONTAL = 14
const ROW_RADIUS = 18
const ROW_BORDER_WIDTH = 1.5
const CONTENT_GAP = 7
const OPEN_ENDED_BUCKET = TIME_BUCKETS[TIME_BUCKETS.length - 1]

type ToneKey = keyof typeof paletteTones
type RowState = 'selected' | 'included' | 'resting'

const ROW_BACKGROUND_TONE: Record<RowState, ToneKey> = {
  selected: 'tint',
  included: 'tintSoft',
  resting: 'card',
}

const FILL_TONE: Record<RowState, ToneKey> = {
  selected: 'action',
  included: 'actionSoft',
  resting: 'dividerStrong',
}

const getRowState = (selected: boolean, included: boolean): RowState => {
  if (selected) return 'selected'
  if (included) return 'included'

  return 'resting'
}

interface TaxonomyLadderRowProps extends TaxonomyOptionProps {
  index: number
  included: boolean
}

const TaxonomyLadderRow = memo(
  ({ group, slug, selected, count, disabled, onToggle, index, included }: TaxonomyLadderRowProps) => {
    const { t } = useTranslation()
    const label = t(`taxonomy.timeLadder.${slug}`)
    const accessibilityLabel = useOptionAccessibilityLabel(label, count)
    const handlePress = useOptionPress({ group, slug, onToggle })

    const state = getRowState(selected, included)
    const backgroundColor = useResolvedTone(ROW_BACKGROUND_TONE[state])
    const fillColor = useResolvedTone(FILL_TONE[state])
    const selectedBorder = useResolvedTone('action')
    const restingRadio = useResolvedTone('checkboxRing')

    const borderColor = selected ? selectedBorder : 'transparent'
    const radioBorderColor = selected ? selectedBorder : restingRadio
    const fillWidth = `${((index + 1) / TIME_BUCKETS.length) * 100}%` as const

    const baseStyle = useMemo(() => [styles.row, { backgroundColor, borderColor }], [backgroundColor, borderColor])
    const radioStyle = useMemo(() => [styles.radio, { borderColor: radioBorderColor }], [radioBorderColor])
    const dotStyle = useMemo(() => [styles.dot, { backgroundColor: selectedBorder }], [selectedBorder])
    const fillStyle = useMemo(() => [styles.fill, { width: fillWidth, backgroundColor: fillColor }], [fillWidth, fillColor])
    const getPressableStyle = useOptionPressableStyle(baseStyle, disabled)
    const accessibilityState = useCheckedAccessibilityState(selected, disabled)

    return (
      <Pressable
        onPress={handlePress}
        disabled={disabled}
        style={getPressableStyle}
        accessibilityRole="radio"
        accessibilityLabel={accessibilityLabel}
        accessibilityState={accessibilityState}
      >
        <View style={radioStyle}>{selected ? <View style={dotStyle} /> : null}</View>
        <View style={styles.content}>
          <View style={styles.line}>
            <AppText variant="rowTitle" numberOfLines={1}>
              {label}
            </AppText>
            <OptionCount count={count} />
          </View>
          <View style={styles.track}>
            <View style={fillStyle} />
          </View>
        </View>
      </Pressable>
    )
  },
)

const TaxonomyLadder = ({ group, selected, counts, onToggle }: TaxonomyOptionsProps) => {
  const { t } = useTranslation()

  const selectedIndex = TIME_BUCKETS.findIndex((slug) => selected.includes(slug))
  const includesShorter = selectedIndex > 0 && TIME_BUCKETS[selectedIndex] !== OPEN_ENDED_BUCKET

  return (
    <View style={styles.list} accessibilityRole="radiogroup" accessibilityLabel={groupLabel(t, group)}>
      {TIME_BUCKETS.map((slug, index) => (
        <TaxonomyLadderRow
          key={slug}
          group={group}
          index={index}
          included={includesShorter && index < selectedIndex}
          onToggle={onToggle}
          {...toOptionItem(slug, index === selectedIndex, counts)}
        />
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  list: { gap: space.sm },
  row: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: ROW_GAP,
    paddingHorizontal: ROW_PADDING_HORIZONTAL,
    borderRadius: ROW_RADIUS,
    borderWidth: ROW_BORDER_WIDTH,
  },
  radio: {
    width: RADIO_SIZE,
    height: RADIO_SIZE,
    borderRadius: RADIO_SIZE / 2,
    borderWidth: 2,
    backgroundColor: palette.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: { width: DOT_SIZE, height: DOT_SIZE, borderRadius: DOT_SIZE / 2 },
  content: { flex: 1, gap: CONTENT_GAP },
  line: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm },
  track: { height: TRACK_HEIGHT, borderRadius: TRACK_HEIGHT / 2, backgroundColor: palette.control, overflow: 'hidden' },
  fill: { height: TRACK_HEIGHT, borderRadius: radius.round },
})

export default memo(TaxonomyLadder)
