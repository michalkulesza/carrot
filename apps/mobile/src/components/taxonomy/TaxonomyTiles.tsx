import { memo, useMemo } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { SymbolView } from 'expo-symbols'
import { GROUP_SLUGS } from '@carrot/shared/taxonomy'
import { radius, space } from '../../theme'
import { useResolvedTone } from '../../hooks/useResolvedTone'
import { AppText } from '../ui'
import OptionCount from './OptionCount'
import TaxonomyCheckbox from './TaxonomyCheckbox'
import { TILE_SF_SYMBOLS } from './taxonomySheetConstants'
import {
  useCheckedAccessibilityState,
  useOptionItems,
  useOptionPressableStyle,
  type TaxonomyOptionProps,
  type TaxonomyOptionsProps,
} from './optionShared'
import { useTaxonomyOption } from './useTaxonomyOption'

const ICON_SIZE = 22
const GRID_GAP = 10
const TILE_PADDING_HORIZONTAL = 14
const CHECKBOX_INSET = 10
const TILE_BORDER_WIDTH = 1.5

const TaxonomyTile = memo(({ group, slug, selected, count, disabled, onToggle }: TaxonomyOptionProps) => {
  const { label, accessibilityLabel, handlePress } = useTaxonomyOption({ group, slug, count, onToggle })
  const restingBackground = useResolvedTone('card')
  const selectedBackground = useResolvedTone('tint')
  const selectedBorder = useResolvedTone('action')
  const restingIcon = useResolvedTone('ink')
  const selectedIcon = useResolvedTone('actionText')

  const symbol = TILE_SF_SYMBOLS[group]?.[slug]
  const backgroundColor = selected ? selectedBackground : restingBackground
  const borderColor = selected ? selectedBorder : 'transparent'
  const baseStyle = useMemo(() => [styles.tile, { backgroundColor, borderColor }], [backgroundColor, borderColor])
  const getPressableStyle = useOptionPressableStyle(baseStyle, disabled)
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
      {symbol ? (
        <SymbolView name={symbol} size={ICON_SIZE} tintColor={selected ? selectedIcon : restingIcon} />
      ) : null}
      <View style={styles.checkbox}>
        <TaxonomyCheckbox checked={selected} />
      </View>
      <View style={styles.footer}>
        <AppText variant="rowTitle" numberOfLines={1} style={styles.label}>
          {label}
        </AppText>
        <OptionCount count={count} />
      </View>
    </Pressable>
  )
})

const TaxonomyTiles = ({ group, selected, counts, onToggle }: TaxonomyOptionsProps) => {
  const items = useOptionItems(GROUP_SLUGS[group], selected, counts)

  return (
    <View style={styles.grid}>
      {items.map((item) => (
        <TaxonomyTile key={item.slug} group={group} onToggle={onToggle} {...item} />
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GRID_GAP },
  tile: {
    flexBasis: '45%',
    flexGrow: 1,
    minHeight: 84,
    borderRadius: radius.card,
    borderWidth: TILE_BORDER_WIDTH,
    paddingVertical: space.md,
    paddingHorizontal: TILE_PADDING_HORIZONTAL,
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  checkbox: { position: 'absolute', top: CHECKBOX_INSET, right: CHECKBOX_INSET },
  footer: { flexDirection: 'row', alignItems: 'baseline', alignSelf: 'stretch', gap: space.sm },
  label: { flex: 1 },
})

export default memo(TaxonomyTiles)
