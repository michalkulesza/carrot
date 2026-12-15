import { useCallback, useRef } from 'react'
import { ActivityIndicator, GestureResponderEvent, Pressable, StyleSheet, Text, View } from 'react-native'
import type { HouseholdOut } from '@carrot/shared/types'
import { SymbolView } from 'expo-symbols'
import { paletteTones } from '../theme/colors'
import { typography } from '../theme'
import { useResolvedColorScheme } from '../context/ColorSchemeContext'
import type { ContextMenuAnchor } from './ContextMenu'
import Avatar from './Avatar'
import { measureAnchorFromPress } from '../hooks/useMeasuredAnchor'

const HIT_SLOP = { top: 8, bottom: 8, left: 8, right: 8 }

const HouseholdHeaderTitle = ({
  title,
  onOpenHouseholdMenu,
  activeHousehold,
  isLoadingHouseholds,
  prominent = false,
}: {
  title: string
  onOpenHouseholdMenu: (anchor: ContextMenuAnchor) => void
  activeHousehold: HouseholdOut | null
  isLoadingHouseholds: boolean
  prominent?: boolean
}) => {
  const chipRef = useRef<View>(null)
  const handlePress = useCallback(
    (event: GestureResponderEvent) => measureAnchorFromPress(chipRef.current, event, onOpenHouseholdMenu),
    [onOpenHouseholdMenu],
  )
  const colorScheme = useResolvedColorScheme()
  const toneIndex = colorScheme === 'dark' ? 1 : 0
  const plainTitleColor = colorScheme === 'dark' ? '#ffffff' : '#000000'
  const titleColor = prominent ? paletteTones.ink[toneIndex] : plainTitleColor
  const caretColor = paletteTones.textTertiary[toneIndex]
  const titleStyle = [prominent ? styles.prominentTitleText : styles.headerTitleText, { color: titleColor }]

  return (
    // width: '100%' on headerTitleWrap stops iOS from centering this custom
    // headerTitle view when the nav bar has extra room (e.g. iPhone Pro Max).
    <View style={styles.headerTitleWrap}>
      {isLoadingHouseholds ? (
        <View style={styles.headerAvatarLoading}>
          <ActivityIndicator size="small" />
        </View>
      ) : (
        <Pressable
          ref={chipRef}
          collapsable={false}
          onPress={handlePress}
          pointerEvents="box-only"
          hitSlop={HIT_SLOP}
          accessibilityRole="button"
          accessibilityLabel={activeHousehold?.name ?? title}
        >
          <View style={styles.avatarRow}>
            <Avatar name={activeHousehold?.name ?? ''} color={activeHousehold?.color} size={prominent ? 40 : 28} />
            {prominent ? (
              <SymbolView name="chevron.down" size={CARET_SIZE} weight="semibold" tintColor={caretColor} />
            ) : null}
          </View>
        </Pressable>
      )}
      <Text style={titleStyle} numberOfLines={1}>
        {title}
      </Text>
    </View>
  )
}

export default HouseholdHeaderTitle

const CARET_SIZE = 12

const styles = StyleSheet.create({
  avatarRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  prominentTitleText: typography.screenTitle,
  headerTitleWrap: { flexDirection: 'row', alignItems: 'center', gap: 8, width: '100%' },
  headerTitleText: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '600',
  },
  headerAvatarLoading: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
})
