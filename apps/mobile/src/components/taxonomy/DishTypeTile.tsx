import { memo, useCallback, useEffect, useMemo } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated'
import { MenuView } from '@react-native-menu/menu'
import { LinearGradient } from 'expo-linear-gradient'
import { SymbolView, type SFSymbol } from 'expo-symbols'
import { useTranslation } from 'react-i18next'
import { DISH_TYPE_SF_SYMBOLS, taxonomyLabel, type DishType } from '@carrot/shared/taxonomy'
import ThumbnailImage from '../ThumbnailImage'
import { selectionHaptic } from '../ui/haptics'
import { calmTiming, palette, radius, space, tileScrim, typography, useMotion, usePressScale } from '../../theme'
import { DISH_TILE_HEIGHT, DISH_TILE_WIDTH } from './dishTypeMetrics'
import { useDishTypeThumbnailMenu } from './useDishTypeThumbnailMenu'

interface DishTypeTileProps {
  dishType: DishType
  count: number
  imageUrl: string | null
  selected: boolean
  dimmed: boolean
  onPress: (dishType: DishType) => void
  onChangeThumbnail: (dishType: DishType) => void
}

const RING_WIDTH = 3
const BADGE_SIZE = 20
const FALLBACK_SYMBOL_SIZE = 26
const DIMMED_SCALE = 0.97
const CAPTION_INSET_LEFT = 10
const CAPTION_INSET_RIGHT = 8
const CAPTION_INSET_BOTTOM = 7
const ABSOLUTE_FILL = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const
const IMAGE_STYLE = { width: DISH_TILE_WIDTH, height: DISH_TILE_HEIGHT }

const DishTypeTile = ({
  dishType,
  count,
  imageUrl,
  selected,
  dimmed,
  onPress,
  onChangeThumbnail,
}: DishTypeTileProps) => {
  const { t } = useTranslation()
  const motion = useMotion()
  const reduceMotion = useReducedMotion()
  const { animatedStyle: pressStyle, onPressIn, onPressOut } = usePressScale()
  const scale = useSharedValue(1)
  const { actions, accessibilityActions, handlePressAction, handleAccessibilityAction, handleOpenMenu } =
    useDishTypeThumbnailMenu({ dishType, onChangeThumbnail })

  const targetScale = dimmed ? DIMMED_SCALE : 1
  const label = taxonomyLabel(t, 'dishType', dishType)
  const accessibilityLabel = `${label}, ${t('browse.recipeCount', { count })}`
  const hasImage = imageUrl !== null
  const symbol = DISH_TYPE_SF_SYMBOLS[dishType] as SFSymbol
  const labelColor = hasImage ? palette.onImage : palette.tintText
  const countColor = hasImage ? palette.onImage : palette.actionText

  useEffect(() => {
    scale.value = reduceMotion ? targetScale : withTiming(targetScale, calmTiming)
  }, [targetScale, reduceMotion, scale])

  const selectionStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }))
  const containerStyle = useMemo(() => [styles.container, pressStyle], [pressStyle])
  const accessibilityState = useMemo(() => ({ selected }), [selected])

  const handlePress = useCallback(() => {
    selectionHaptic()
    onPress(dishType)
  }, [onPress, dishType])

  return (
    <MenuView
      actions={actions}
      shouldOpenOnLongPress
      onOpenMenu={handleOpenMenu}
      onPressAction={handlePressAction}
    >
      <Pressable
        onPress={handlePress}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityState={accessibilityState}
        accessibilityActions={accessibilityActions}
        onAccessibilityAction={handleAccessibilityAction}
      >
        <Animated.View style={containerStyle}>
          <Animated.View style={[styles.tile, selectionStyle]}>
            {hasImage ? (
              <>
                <ThumbnailImage url={imageUrl} size="small" style={IMAGE_STYLE} />
                <LinearGradient colors={tileScrim.colors} locations={tileScrim.locations} style={StyleSheet.absoluteFill} pointerEvents="none" />
              </>
            ) : (
              <View style={styles.fallback}>
                <SymbolView name={symbol} size={FALLBACK_SYMBOL_SIZE} weight="semibold" tintColor={palette.actionText} />
              </View>
            )}
            <View style={styles.caption}>
              <Text style={[styles.label, { color: labelColor }]} numberOfLines={1}>
                {label}
              </Text>
              <Text style={[styles.count, { color: countColor }]}>{count}</Text>
            </View>
            {selected ? <View style={styles.ring} pointerEvents="none" /> : null}
          </Animated.View>
          {selected ? (
            <Animated.View entering={motion.badgeIn} style={styles.badge}>
              <SymbolView name="checkmark" size={11} weight="heavy" tintColor={palette.onAction} />
            </Animated.View>
          ) : null}
        </Animated.View>
      </Pressable>
    </MenuView>
  )
}

const styles = StyleSheet.create({
  container: { width: DISH_TILE_WIDTH, height: DISH_TILE_HEIGHT },
  tile: {
    width: DISH_TILE_WIDTH,
    height: DISH_TILE_HEIGHT,
    borderRadius: radius.tile,
    overflow: 'hidden',
    backgroundColor: palette.tint,
  },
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
    ...ABSOLUTE_FILL,
    borderRadius: radius.tile,
    borderWidth: RING_WIDTH,
    borderColor: palette.action,
  },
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
