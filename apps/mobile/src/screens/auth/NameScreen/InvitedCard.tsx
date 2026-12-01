import { memo, useCallback, useMemo } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import Animated from 'react-native-reanimated'
import { useTranslation } from 'react-i18next'
import type { InvitationOut } from '@carrot/shared/types'
import Avatar from '../../../components/Avatar'
import { AppText } from '../../../components/ui'
import { selectionHaptic } from '../../../components/ui/haptics'
import { palette, radius, space, useMotion } from '../../../theme'
import { inviterName } from './helpers'

interface InvitedCardProps {
  invitation: InvitationOut
  selected: boolean
  onSelect: (id: string) => void
}

const BORDER_WIDTH = 1.5

const InvitedCard = ({ invitation, selected, onSelect }: InvitedCardProps) => {
  const { t } = useTranslation()
  const { rowEntering, rowExiting, rowLayout } = useMotion()

  const handlePress = useCallback(() => {
    selectionHaptic()
    onSelect(invitation.id)
  }, [onSelect, invitation.id])

  const accessibilityState = useMemo(() => ({ checked: selected }), [selected])
  const cardStyle = useMemo(() => [styles.card, selected && styles.selected], [selected])
  const invitedBy = t('onboarding.name.invitedBy', { name: inviterName(invitation) })

  return (
    <Animated.View entering={rowEntering} exiting={rowExiting} layout={rowLayout}>
      <Pressable
        onPress={handlePress}
        accessibilityRole="radio"
        accessibilityState={accessibilityState}
        accessibilityLabel={`${invitation.household_name}. ${invitedBy}`}
        style={cardStyle}
      >
        <Avatar name={invitation.household_name} color={palette.avatarHousehold} size={44} shape="rounded" />
        <View style={styles.text}>
          <AppText variant="rowTitle" tone="glassInk" numberOfLines={1}>
            {invitation.household_name}
          </AppText>
          <AppText variant="tileMeta" tone="glassTextSecondary" numberOfLines={1}>
            {invitedBy}
          </AppText>
        </View>
      </Pressable>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
    borderRadius: radius.option,
    borderWidth: BORDER_WIDTH,
    borderColor: palette.glassChoiceBorder,
    backgroundColor: palette.glassChoiceFill,
  },
  selected: { borderColor: palette.glassAction, backgroundColor: palette.glassChoiceSelectedFill },
  text: { flex: 1, gap: space.xs },
})

export default memo(InvitedCard)
