import { StyleSheet, Pressable, Text, View } from 'react-native'
import { SymbolView } from 'expo-symbols'
import { useTranslation } from 'react-i18next'
import { palette } from '../../theme'
import { MENU_ROW_GAP, MENU_ROW_PADDING_H } from './constants'
import { menuIcons } from './menuIcons'
import type { ContextMenuBanner } from './types'

export const MenuHeader = ({ title, message }: { title?: string; message?: string }) => (
  <View style={styles.header}>
    {title ? <Text style={styles.headerTitle}>{title}</Text> : null}
    {message ? (
      <Text style={styles.headerMessage} numberOfLines={2}>
        {message}
      </Text>
    ) : null}
  </View>
)

export const MenuTip = ({ text }: { text: string }) => (
  <View style={styles.tip}>
    <SymbolView name={menuIcons.lightbulb} size={16} tintColor={palette.textSecondary} />
    <Text style={styles.tipText}>{text}</Text>
  </View>
)

export const MenuBackRow = ({ title, onPress }: { title: string; onPress: () => void }) => {
  const { t } = useTranslation()

  return (
    <Pressable
      style={({ pressed }) => [styles.back, pressed && styles.pressed]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t('common.back')}
    >
      <SymbolView name={menuIcons.chevronLeft} size={18} tintColor={palette.menuCheck} />
      <Text style={styles.backTitle} numberOfLines={1}>
        {title}
      </Text>
    </Pressable>
  )
}

export const MenuBanner = ({ banner, onPress }: { banner: ContextMenuBanner; onPress: (action: () => void) => void }) => (
  <View style={styles.banner}>
    <SymbolView name={banner.icon} size={20} tintColor={palette.menuCheck} />
    <View style={styles.bannerText}>
      <Text style={styles.bannerTitle} numberOfLines={1}>
        {banner.title}
      </Text>
      {banner.subtitle ? (
        <Text style={styles.bannerSubtitle} numberOfLines={1}>
          {banner.subtitle}
        </Text>
      ) : null}
    </View>
    <Pressable
      style={styles.pill}
      onPress={() => onPress(banner.onPress)}
      accessibilityRole="button"
      accessibilityLabel={banner.actionLabel}
    >
      <Text style={styles.pillText}>{banner.actionLabel}</Text>
    </Pressable>
  </View>
)

const styles = StyleSheet.create({
  header: {
    paddingTop: 13,
    paddingHorizontal: MENU_ROW_PADDING_H,
    paddingBottom: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: palette.menuSeparator,
  },
  headerTitle: { fontSize: 13, fontWeight: '600', color: palette.textSecondary },
  headerMessage: { fontSize: 13, color: palette.textTertiary },
  tip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: MENU_ROW_PADDING_H,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: palette.menuSeparator,
  },
  tipText: { flex: 1, fontSize: 13, color: palette.textSecondary },
  back: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 13,
    paddingHorizontal: MENU_ROW_PADDING_H,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: palette.menuSeparator,
  },
  backTitle: { flex: 1, fontSize: 15, fontWeight: '600', color: palette.ink },
  pressed: { backgroundColor: palette.menuPressed },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: MENU_ROW_GAP,
    margin: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: palette.menuBannerTint,
  },
  bannerText: { flex: 1 },
  bannerTitle: { fontSize: 14, fontWeight: '600', color: palette.ink },
  bannerSubtitle: { fontSize: 12, color: palette.textSecondary },
  pill: { paddingVertical: 6, paddingHorizontal: 12, borderRadius: 999, backgroundColor: palette.menuCheck },
  pillText: { fontSize: 13, fontWeight: '600', color: palette.onAction },
})
