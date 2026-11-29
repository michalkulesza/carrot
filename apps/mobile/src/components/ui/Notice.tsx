import { memo, type ReactNode } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { SymbolView, type SFSymbol } from 'expo-symbols'
import { palette, radius, space, typography } from '../../theme'

type NoticeTone = 'allergen' | 'success' | 'error'

interface NoticeAction {
  label: string
  onPress: () => void
}

interface NoticeProps {
  children: ReactNode
  icon?: SFSymbol
  tone?: NoticeTone
  action?: NoticeAction
}

const ICON_SIZE = 16
const ACTION_HIT_SLOP = 12

const TONES: Record<NoticeTone, { background: string; foreground: string; icon: SFSymbol }> = {
  allergen: { background: palette.allergen, foreground: palette.allergenText, icon: 'info.circle' },
  success: { background: palette.successBg, foreground: palette.success, icon: 'checkmark.circle.fill' },
  error: { background: palette.errorBg, foreground: palette.error, icon: 'exclamationmark.circle.fill' },
}

const Notice = ({ children, icon, tone = 'allergen', action }: NoticeProps) => {
  const { background, foreground, icon: toneIcon } = TONES[tone]

  const noticeStyle = [styles.notice, { backgroundColor: background }]
  const actionStyle = [styles.action, { color: foreground }]

  return (
    <View style={noticeStyle}>
      <View style={styles.icon}>
        <SymbolView name={icon ?? toneIcon} size={ICON_SIZE} weight="semibold" tintColor={foreground} />
      </View>
      <View style={styles.body}>{children}</View>
      {action ? (
        <Pressable onPress={action.onPress} hitSlop={ACTION_HIT_SLOP} accessibilityRole="button" accessibilityLabel={action.label}>
          <Text style={actionStyle}>{action.label}</Text>
        </Pressable>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  notice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.md,
    paddingVertical: space.md,
    paddingHorizontal: space.lg,
    borderRadius: radius.control,
  },
  icon: { paddingTop: 2 },
  body: { flex: 1 },
  action: { ...typography.chip, textDecorationLine: 'underline' },
})

export default memo(Notice)
