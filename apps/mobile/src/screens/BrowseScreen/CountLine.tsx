import { memo, useCallback, useMemo } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import Animated from 'react-native-reanimated'
import { MenuView, type MenuAction, type NativeActionEvent } from '@react-native-menu/menu'
import { SymbolView } from 'expo-symbols'
import { useTranslation } from 'react-i18next'
import { AppText } from '../../components/ui'
import { lightHaptic, mediumHaptic } from '../../components/ui/haptics'
import { palette, radius, screenGutter, useMotion } from '../../theme'
import {
  COUNT_LINE_PAD_BOTTOM,
  COUNT_LINE_PAD_TOP,
  SORT_BUTTON_HEIGHT,
  SORT_OPTIONS,
  type SortMode,
} from './helpers'

interface CountLineProps {
  count: number
  sort: SortMode
  hasActiveFilters: boolean
  onSortChange: (sort: SortMode) => void
  onClearAll: () => void
}

const SORT_ICON_SIZE = 13
const SORT_BUTTON_PADDING = 10
const ACTIONS_GAP = 12
const SORT_GAP = 4
const HIT_SLOP = { top: 8, bottom: 8, left: 8, right: 8 }

const CountLine = ({ count, sort, hasActiveFilters, onSortChange, onClearAll }: CountLineProps) => {
  const { t } = useTranslation()
  const motion = useMotion()

  const sortByLabel = t('recipes.sortBy')
  const sortLabel = t(SORT_OPTIONS.find((option) => option.key === sort)?.labelKey ?? SORT_OPTIONS[0].labelKey)

  const sortActions = useMemo<MenuAction[]>(
    () =>
      SORT_OPTIONS.map((option) => ({
        id: option.key,
        title: t(option.labelKey),
        state: sort === option.key ? ('on' as const) : ('off' as const),
      })),
    [sort, t],
  )

  const handlePressSortAction = useCallback(
    ({ nativeEvent }: NativeActionEvent) => {
      mediumHaptic()
      onSortChange(nativeEvent.event as SortMode)
    },
    [onSortChange],
  )

  const handleClearAll = useCallback(() => {
    lightHaptic()
    onClearAll()
  }, [onClearAll])

  return (
    <View style={styles.container}>
      <Animated.View key={count} entering={motion.fade}>
        <AppText variant="countLabel" tabular>
          {t('browse.recipeCount', { count })}
        </AppText>
      </Animated.View>
      <View style={styles.actions}>
        {hasActiveFilters ? (
          <Animated.View entering={motion.fade} exiting={motion.exiting}>
            <Pressable
              onPress={handleClearAll}
              hitSlop={HIT_SLOP}
              accessibilityRole="button"
              accessibilityLabel={t('browse.clearAll')}
            >
              <AppText variant="chip" tone="actionText">
                {t('browse.clearAll')}
              </AppText>
            </Pressable>
          </Animated.View>
        ) : null}
        <MenuView title={sortByLabel} actions={sortActions} onPressAction={handlePressSortAction}>
          <View style={styles.sortButton} accessible accessibilityRole="button" accessibilityLabel={`${sortByLabel}: ${sortLabel}`}>
            <SymbolView name="arrow.up.arrow.down" size={SORT_ICON_SIZE} weight="semibold" tintColor={palette.ink} />
            <AppText variant="linkChip" numberOfLines={1}>
              {sortLabel}
            </AppText>
          </View>
        </MenuView>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: COUNT_LINE_PAD_TOP,
    paddingBottom: COUNT_LINE_PAD_BOTTOM,
    paddingHorizontal: screenGutter,
  },
  actions: { flexDirection: 'row', alignItems: 'center', gap: ACTIONS_GAP },
  sortButton: {
    height: SORT_BUTTON_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SORT_GAP,
    paddingHorizontal: SORT_BUTTON_PADDING,
    borderRadius: radius.input,
    backgroundColor: palette.control,
  },
})

export default memo(CountLine)
