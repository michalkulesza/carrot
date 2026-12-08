import { memo, useCallback, useMemo, useRef, useState } from 'react'
import { Pressable, Text, type LayoutChangeEvent } from 'react-native'
import Animated, { FadeOut, Keyframe } from 'react-native-reanimated'
import { SymbolView, type SFSymbol } from 'expo-symbols'
import { useTranslation } from 'react-i18next'
import type { MealPlanEntry } from '@carrot/shared/types'
import { palette } from '../../theme'
import { getEntryTitle } from '../../features/mealPlan/weeks'
import { MENU_ITEM_HEIGHT, MENU_WIDTH } from './menuLayout'
import { styles } from './styles'

const MENU_MARGIN = 20
const ANCHOR_GAP = 8
const EXIT_MS = 120

const enteringBelow = new Keyframe({
  0: { opacity: 0, transform: [{ scale: 0.92 }] },
  100: { opacity: 1, transform: [{ scale: 1 }] },
}).duration(160)

const exiting = FadeOut.duration(EXIT_MS)

export interface DishMenuAnchor {
  x: number
  y: number
  width: number
  height: number
}

export interface DishMenuState {
  entry: MealPlanEntry
  anchor: DishMenuAnchor
}

interface MenuItem {
  key: string
  label: string
  symbol: SFSymbol
  destructive?: boolean
  run: () => void
}

interface DishContextMenuProps {
  menu: DishMenuState
  coveredTop: number
  coveredBottom: number
  onClose: () => void
  onViewRecipe: (entry: MealPlanEntry) => void
  onMoveTo: (entry: MealPlanEntry) => void
  onRemove: (entry: MealPlanEntry) => void
}

const DishContextMenu = ({
  menu,
  coveredTop,
  coveredBottom,
  onClose,
  onViewRecipe,
  onMoveTo,
  onRemove,
}: DishContextMenuProps) => {
  const { t } = useTranslation()
  const { entry, anchor } = menu

  const [size, setSize] = useState<{ width: number; height: number } | null>(null)
  const handledRef = useRef(false)

  const handleLayout = useCallback((e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout
    setSize({ width, height })
  }, [])

  const items = useMemo<MenuItem[]>(
    () => [
      ...(entry.recipe
        ? [{ key: 'view', label: t('mealPlan.viewRecipe'), symbol: 'book' as const, run: () => onViewRecipe(entry) }]
        : []),
      { key: 'move', label: t('mealPlan.moveTo'), symbol: 'calendar', run: () => onMoveTo(entry) },
      { key: 'remove', label: t('common.remove'), symbol: 'trash', destructive: true, run: () => onRemove(entry) },
    ],
    [entry, t, onViewRecipe, onMoveTo, onRemove],
  )

  const handleSelect = useCallback(
    (item: MenuItem) => {
      if (handledRef.current) return

      handledRef.current = true
      onClose()
      item.run()
    },
    [onClose],
  )

  const cardStyle = useMemo(() => {
    if (!size) return null

    const cardHeight = items.length * MENU_ITEM_HEIGHT
    const below = anchor.y + anchor.height + ANCHOR_GAP
    const fitsBelow = below + cardHeight <= size.height - coveredBottom
    const top = fitsBelow ? below : Math.max(coveredTop, anchor.y - ANCHOR_GAP - cardHeight)
    const left = Math.min(Math.max(anchor.x, MENU_MARGIN), size.width - MENU_MARGIN - MENU_WIDTH)

    return [styles.menuCard, { top, left, transformOrigin: fitsBelow ? 'top left' : 'bottom left' } as const]
  }, [size, items.length, anchor, coveredTop, coveredBottom])

  return (
    <Animated.View
      style={styles.menuOverlay}
      exiting={exiting}
      onLayout={handleLayout}
      accessibilityViewIsModal
      onAccessibilityEscape={onClose}
    >
      <Pressable style={styles.menuBackdrop} onPress={onClose} accessible={false} />
      {cardStyle ? (
        <Animated.View style={cardStyle} entering={enteringBelow} accessibilityLabel={getEntryTitle(entry)}>
          {items.map((item, index) => (
            <MenuRow key={item.key} item={item} first={index === 0} onSelect={handleSelect} />
          ))}
        </Animated.View>
      ) : null}
    </Animated.View>
  )
}

interface MenuRowProps {
  item: MenuItem
  first: boolean
  onSelect: (item: MenuItem) => void
}

const MenuRow = memo(({ item, first, onSelect }: MenuRowProps) => {
  const handlePress = useCallback(() => onSelect(item), [onSelect, item])
  const rowStyle = useCallback(
    ({ pressed }: { pressed: boolean }) => [styles.menuItem, !first && styles.menuItemSeparator, pressed && styles.menuItemPressed],
    [first],
  )
  const labelStyle = [styles.menuLabel, item.destructive && styles.menuLabelDestructive]

  return (
    <Pressable style={rowStyle} onPress={handlePress} accessibilityRole="button" accessibilityLabel={item.label}>
      <Text style={labelStyle}>{item.label}</Text>
      <SymbolView name={item.symbol} size={17} tintColor={item.destructive ? palette.error : palette.ink} />
    </Pressable>
  )
})

export default memo(DishContextMenu)
