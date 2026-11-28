import { memo } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { GROUP_SLUGS } from '@carrot/shared/taxonomy'
import { palette, space } from '../../theme'
import { AppText } from '../ui'
import OptionCount from './OptionCount'
import TaxonomyCheckbox from './TaxonomyCheckbox'
import {
  useCheckedAccessibilityState,
  useOptionItems,
  useOptionPressableStyle,
  type TaxonomyOptionProps,
  type TaxonomyOptionsProps,
} from './optionShared'
import { useTaxonomyOption } from './useTaxonomyOption'

const ROW_GAP = 10
const ROW_PADDING_HORIZONTAL = 2

const TaxonomyChecklistRow = memo(({ group, slug, selected, count, disabled, onToggle }: TaxonomyOptionProps) => {
  const { label, accessibilityLabel, handlePress } = useTaxonomyOption({ group, slug, count, onToggle })

  const getPressableStyle = useOptionPressableStyle(styles.row, disabled)
  const accessibilityState = useCheckedAccessibilityState(selected, disabled)

  return (
    <Pressable
      onPress={handlePress}
      disabled={disabled}
      style={getPressableStyle}
      accessibilityRole="checkbox"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={accessibilityState}
    >
      <TaxonomyCheckbox checked={selected} />
      <AppText variant={selected ? 'rowTitle' : 'body'} numberOfLines={1} style={styles.label}>
        {label}
      </AppText>
      <OptionCount count={count} tone="textTertiary" />
    </Pressable>
  )
})

const TaxonomyChecklist = ({ group, selected, counts, onToggle }: TaxonomyOptionsProps) => {
  const items = useOptionItems(GROUP_SLUGS[group], selected, counts)

  return (
    <View style={styles.rows}>
      {items.map((item) => (
        <TaxonomyChecklistRow key={item.slug} group={group} onToggle={onToggle} {...item} />
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  rows: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.md },
  row: {
    width: '48%',
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: ROW_GAP,
    paddingHorizontal: ROW_PADDING_HORIZONTAL,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: palette.dividerCard,
  },
  label: { flex: 1 },
})

export default memo(TaxonomyChecklist)
