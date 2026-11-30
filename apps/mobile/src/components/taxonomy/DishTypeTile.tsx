import { memo, useCallback, useMemo, type ReactNode } from 'react'
import { Pressable, StyleSheet, Text, View, type AccessibilityActionEvent, type AccessibilityActionInfo } from 'react-native'
import { MenuView } from '@react-native-menu/menu'
import { LinearGradient } from 'expo-linear-gradient'
import { SymbolView, type SFSymbol } from 'expo-symbols'
import { useTranslation } from 'react-i18next'
import { DISH_TYPE_SF_SYMBOLS, taxonomyLabel, type DishType } from '@carrot/shared/taxonomy'
import ThumbnailImage from '../ThumbnailImage'
import { selectionHaptic } from '../ui/haptics'
import { palette, radius, space, tileScrim, typography } from '../../theme'
import { DISH_TILE_HEIGHT, DISH_TILE_WIDTH } from './dishTypeMetrics'
import { useDishTypeThumbnailMenu } from './useDishTypeThumbnailMenu'

interface AllDishTypesTileProps {
  variant: 'all'
  count: number
  selected: boolean
  onPress: () => void
}

interface SingleDishTypeTileProps {
  variant?: 'dishType'
  dishType: DishType
  count: number
  imageUrl: string | null
  selected: boolean
  dimmed: boolean
  onPress: (dishType: DishType) => void
  onChangeThumbnail: (dishType: DishType) => void
}

type DishTypeTileProps = AllDishTypesTileProps | SingleDishTypeTileProps

interface DishTileFrameProps {
  label: string
  count: number
  selected: boolean
  dimmed?: boolean
  backgroundColor: string
  labelColor: string
  countColor: string
  onPress: () => void
  accessibilityActions?: AccessibilityActionInfo[]
  onAccessibilityAction?: (event: AccessibilityActionEvent) => void
  children?: ReactNode
}

const RING_GAP = 2.5
const RING_WIDTH = 2
const RING_OFFSET = RING_GAP + RING_WIDTH
const ALL_BORDER_WIDTH = 1.5
const ALL_ICON_SIZE = 18
const ALL_ICON_INSET = 10
const BADGE_SIZE = 20
const FALLBACK_SYMBOL_SIZE = 26
const DIMMED_SCALE = 0.97
const CAPTION_INSET_LEFT = 10
const CAPTION_INSET_RIGHT = 8
const CAPTION_INSET_BOTTOM = 7
const ABSOLUTE_FILL = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const
const IMAGE_STYLE = { width: DISH_TILE_WIDTH, height: DISH_TILE_HEIGHT }

const DishTileFrame = ({
  label,
  count,
  selected,
  dimmed = false,
  backgroundColor,
  labelColor,
  countColor,
  onPress,
  accessibilityActions,
  onAccessibilityAction,
  children,
}: DishTileFrameProps) => {
  const { t } = useTranslation()

  const accessibilityLabel = `${label}, ${t('browse.recipeCount', { count })}`
  const tileStyle = useMemo(
    () => [styles.tile, { backgroundColor }, dimmed && styles.dimmed],
    [backgroundColor, dimmed],
  )
  const labelStyle = useMemo(() => [styles.label, { color: labelColor }], [labelColor])
  const countStyle = useMemo(() => [styles.count, { color: countColor }], [countColor])
  const accessibilityState = useMemo(() => ({ selected }), [selected])

  const handlePress = useCallback(() => {
    selectionHaptic()
    onPress()
  }, [onPress])

  return (
    <Pressable
      onPress={handlePress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={accessibilityState}
      accessibilityActions={accessibilityActions}
      onAccessibilityAction={onAccessibilityAction}
    >
      <View style={styles.container}>
        {selected ? <View style={styles.ring} pointerEvents="none" /> : null}
        <View style={tileStyle}>
          {children}
          <View style={styles.caption}>
            <Text style={labelStyle} numberOfLines={1}>
              {label}
            </Text>
            <Text style={countStyle}>{count}</Text>
          </View>
        </View>
        {selected ? (
          <View style={styles.badge}>
            <SymbolView name="checkmark" size={11} weight="heavy" tintColor={palette.onAction} />
          </View>
        ) : null}
      </View>
    </Pressable>
  )
}

const AllTile = ({ count, selected, onPress }: Omit<AllDishTypesTileProps, 'variant'>) => {
  const { t } = useTranslation()

  return (
    <DishTileFrame
      label={t('browse.all')}
      count={count}
      selected={selected}
      backgroundColor={palette.background}
      labelColor={palette.ink}
      countColor={palette.ink}
      onPress={onPress}
    >
      <View style={styles.allBorder} pointerEvents="none" />
      <View style={styles.allIcon}>
        <SymbolView name="square.grid.2x2" size={ALL_ICON_SIZE} weight="semibold" tintColor={palette.action} />
      </View>
    </DishTileFrame>
  )
}

const SingleDishTypeTile = ({
  dishType,
  count,
  imageUrl,
  selected,
  dimmed,
  onPress,
  onChangeThumbnail,
}: Omit<SingleDishTypeTileProps, 'variant'>) => {
  const { t } = useTranslation()
  const { actions, accessibilityActions, handlePressAction, handleAccessibilityAction, handleOpenMenu } =
    useDishTypeThumbnailMenu({ dishType, onChangeThumbnail })

  const label = taxonomyLabel(t, 'dishType', dishType)
  const hasImage = imageUrl !== null
  const symbol = DISH_TYPE_SF_SYMBOLS[dishType] as SFSymbol
  const labelColor = hasImage ? palette.onImage : palette.tintText
  const countColor = hasImage ? palette.onImage : palette.actionText

  const handlePress = useCallback(() => onPress(dishType), [onPress, dishType])

  return (
    <MenuView actions={actions} shouldOpenOnLongPress onOpenMenu={handleOpenMenu} onPressAction={handlePressAction}>
      <DishTileFrame
        label={label}
        count={count}
        selected={selected}
        dimmed={dimmed}
        backgroundColor={palette.tint}
        labelColor={labelColor}
        countColor={countColor}
        onPress={handlePress}
        accessibilityActions={accessibilityActions}
        onAccessibilityAction={handleAccessibilityAction}
      >
        {hasImage ? (
          <>
            <ThumbnailImage url={imageUrl} size="small" style={IMAGE_STYLE} />
            <LinearGradient
              colors={tileScrim.colors}
              locations={tileScrim.locations}
              style={StyleSheet.absoluteFill}
              pointerEvents="none"
            />
          </>
        ) : (
          <View style={styles.fallback}>
            <SymbolView name={symbol} size={FALLBACK_SYMBOL_SIZE} weight="semibold" tintColor={palette.actionText} />
          </View>
        )}
      </DishTileFrame>
    </MenuView>
  )
}

const DishTypeTile = (props: DishTypeTileProps) => {
  if (props.variant === 'all') return <AllTile {...props} />

  return <SingleDishTypeTile {...props} />
}

const styles = StyleSheet.create({
  container: { width: DISH_TILE_WIDTH, height: DISH_TILE_HEIGHT },
  tile: {
    width: DISH_TILE_WIDTH,
    height: DISH_TILE_HEIGHT,
    borderRadius: radius.tile,
    overflow: 'hidden',
  },
  dimmed: { transform: [{ scale: DIMMED_SCALE }] },
  fallback: { ...ABSOLUTE_FILL, alignItems: 'center', justifyContent: 'center', paddingBottom: space.md },
  caption: {
    position: 'absolute',
    left: CAPTION_INSET_LEFT,
    right: CAPTION_INSET_RIGHT,
    bottom: CAPTION_INSET_BOTTOM,
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: space.xs,
  },
  label: { ...typography.tileLabel, flex: 1 },
  count: { ...typography.tileCount, opacity: 0.85, fontVariant: ['tabular-nums'] },
  ring: {
    position: 'absolute',
    top: -RING_OFFSET,
    left: -RING_OFFSET,
    right: -RING_OFFSET,
    bottom: -RING_OFFSET,
    borderRadius: radius.tile + RING_OFFSET,
    borderWidth: RING_WIDTH,
    borderColor: palette.action,
  },
  allBorder: {
    ...ABSOLUTE_FILL,
    borderRadius: radius.tile,
    borderWidth: ALL_BORDER_WIDTH,
    borderColor: palette.dividerStrong,
  },
  allIcon: { position: 'absolute', top: ALL_ICON_INSET, left: ALL_ICON_INSET },
  badge: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: BADGE_SIZE,
    height: BADGE_SIZE,
    borderRadius: BADGE_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.action,
  },
})

export default memo(DishTypeTile)
