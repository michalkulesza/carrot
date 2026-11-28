import { memo, useEffect, useMemo } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated'
import { useTranslation } from 'react-i18next'
import { SymbolView } from 'expo-symbols'
import { GROUP_SLUGS } from '@carrot/shared/taxonomy'
import { calmTiming, palette, space } from '../../theme'
import { useResolvedTone } from '../../hooks/useResolvedTone'
import { AppText } from '../ui'
import OptionCount from './OptionCount'
import { CUISINE_SECTIONS } from './taxonomySheetConstants'
import {
  useCheckedAccessibilityState,
  useOptionItems,
  useOptionPressableStyle,
  type TaxonomyOptionProps,
  type TaxonomyOptionsProps,
} from './optionShared'
import { useTaxonomyOption } from './useTaxonomyOption'

const TICK_SLOT_WIDTH = 22
const TICK_CIRCLE = 18
const TICK_ICON = 11
const PADDING_RESTING = 14
const PADDING_SELECTED = 6
const COUNT_OPACITY = 0.7
const CHIP_HEIGHT = 40
const CHIP_BORDER_WIDTH = 1.5
const CHIP_GAP = 6
const SECTIONS_GAP = 18
const SECTION_GAP = 10
const CHIP_HIT_SLOP = { top: 2, bottom: 2 }

const TaxonomyOptionChip = memo(({ group, slug, selected, count, disabled, onToggle }: TaxonomyOptionProps) => {
  const reduceMotion = useReducedMotion()
  const { label, accessibilityLabel, handlePress } = useTaxonomyOption({ group, slug, count, onToggle })
  const progress = useSharedValue(selected ? 1 : 0)
  const restingBorder = useResolvedTone('dividerStrong')
  const selectedFill = useResolvedTone('action')
  const restingBackground = useResolvedTone('background')

  useEffect(() => {
    progress.value = reduceMotion ? Number(selected) : withTiming(Number(selected), calmTiming)
  }, [selected, progress, reduceMotion])

  const tickSlotStyle = useAnimatedStyle(() => ({
    width: progress.value * TICK_SLOT_WIDTH,
    opacity: progress.value,
  }))
  const chipPaddingStyle = useAnimatedStyle(() => ({
    paddingLeft: PADDING_RESTING + (PADDING_SELECTED - PADDING_RESTING) * progress.value,
  }))

  const backgroundColor = selected ? selectedFill : restingBackground
  const borderColor = selected ? selectedFill : restingBorder
  const textColor = selected ? palette.onAction : palette.ink
  const chipStyle = useMemo(
    () => [styles.chip, { backgroundColor, borderColor }, chipPaddingStyle],
    [backgroundColor, borderColor, chipPaddingStyle],
  )
  const countStyle = useMemo(() => [styles.count, { color: textColor }], [textColor])
  const tickCircleStyle = useMemo(() => [styles.tickCircle, { backgroundColor: palette.onAction }], [])
  const labelStyle = useMemo(() => ({ color: textColor }), [textColor])
  const getPressableStyle = useOptionPressableStyle(undefined, disabled)
  const accessibilityState = useCheckedAccessibilityState(selected, disabled)

  return (
    <Pressable
      onPress={handlePress}
      disabled={disabled}
      hitSlop={CHIP_HIT_SLOP}
      style={getPressableStyle}
      accessibilityRole="checkbox"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={accessibilityState}
    >
      <Animated.View style={chipStyle}>
        <Animated.View style={[styles.tickSlot, tickSlotStyle]}>
          <View style={tickCircleStyle}>
            <SymbolView name="checkmark" size={TICK_ICON} weight="bold" tintColor={selectedFill} />
          </View>
        </Animated.View>
        <AppText variant="tileTitle" style={labelStyle}>
          {label}
        </AppText>
        <OptionCount count={count} variant="tileMetaMedium" style={countStyle} />
      </Animated.View>
    </Pressable>
  )
})

interface ChipSectionProps extends TaxonomyOptionsProps {
  slugs: readonly string[]
  title?: string
}

const ChipSection = ({ group, slugs, title, selected, counts, onToggle }: ChipSectionProps) => {
  const items = useOptionItems(slugs, selected, counts)

  return (
    <View style={styles.section}>
      {title ? (
        <AppText variant="kicker" tone="textSecondary" accessibilityRole="header">
          {title}
        </AppText>
      ) : null}
      <View style={styles.chips}>
        {items.map((item) => (
          <TaxonomyOptionChip key={item.slug} group={group} onToggle={onToggle} {...item} />
        ))}
      </View>
    </View>
  )
}

const TaxonomyChips = (props: TaxonomyOptionsProps) => {
  const { t } = useTranslation()

  if (props.group !== 'cuisine') return <ChipSection {...props} slugs={GROUP_SLUGS[props.group]} />

  return (
    <View style={styles.sections}>
      {CUISINE_SECTIONS.map((section) => (
        <ChipSection key={section.titleKey} {...props} slugs={section.slugs} title={t(section.titleKey)} />
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  sections: { gap: SECTIONS_GAP },
  section: { gap: SECTION_GAP },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: {
    height: CHIP_HEIGHT,
    borderRadius: CHIP_HEIGHT / 2,
    borderWidth: CHIP_BORDER_WIDTH,
    paddingRight: PADDING_RESTING,
    flexDirection: 'row',
    alignItems: 'center',
    gap: CHIP_GAP,
  },
  tickSlot: { height: TICK_CIRCLE, overflow: 'hidden', justifyContent: 'center', marginRight: -CHIP_GAP },
  tickCircle: {
    width: TICK_CIRCLE,
    height: TICK_CIRCLE,
    borderRadius: TICK_CIRCLE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  count: { opacity: COUNT_OPACITY },
})

export default memo(TaxonomyChips)
