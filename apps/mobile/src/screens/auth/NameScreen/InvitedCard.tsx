import { memo, useCallback } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import Animated from 'react-native-reanimated'
import { Trans, useTranslation } from 'react-i18next'
import type { InvitationOut } from '@carrot/shared/types'
import Avatar from '../../../components/Avatar'
import { Button } from '../../../components/ui'
import { palette, radius, space, typography, useMotion } from '../../../theme'
import { inviterName } from './helpers'

interface InvitedCardProps {
  invitation: InvitationOut
  disabled: boolean
  loading: boolean
  onJoin: (id: string) => void
  onDecline: () => void
}

const AVATAR_SIZE = 44

const InvitedCard = ({ invitation, disabled, loading, onJoin, onDecline }: InvitedCardProps) => {
  const { t } = useTranslation()
  const { rowEntering, rowExiting, rowLayout } = useMotion()

  const handleJoin = useCallback(() => onJoin(invitation.id), [onJoin, invitation.id])

  const inviter = inviterName(invitation)
  const accessibilityLabel = t('onboarding.name.invitedToJoin', {
    inviter,
    household: invitation.household_name,
    interpolation: { escapeValue: false },
  }).replace(/<\/?bold>/g, '')

  return (
    <Animated.View entering={rowEntering} exiting={rowExiting} layout={rowLayout} style={styles.card}>
      <View style={styles.summary} accessible accessibilityLabel={accessibilityLabel}>
        <Avatar name={invitation.household_name} color={palette.avatarHousehold} size={AVATAR_SIZE} />
        <Text style={[typography.subtitle, styles.text]}>
          <Trans
            i18nKey="onboarding.name.invitedToJoin"
            values={{ inviter, household: invitation.household_name }}
            components={{ bold: <Text style={styles.bold} /> }}
          />
        </Text>
      </View>
      <View style={styles.actions}>
        <Button
          label={t('onboarding.name.decline')}
          variant="surface"
          size="lg"
          disabled={disabled}
          onPress={onDecline}
        />
        <View style={styles.join}>
          <Button
            label={t('onboarding.name.ctaJoinNamed', { name: invitation.household_name })}
            size="lg"
            disabled={disabled}
            loading={loading}
            fullWidth
            onPress={handleJoin}
          />
        </View>
      </View>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  card: { padding: space.lg, gap: space.md, borderRadius: radius.card, backgroundColor: palette.tint },
  summary: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  text: { flex: 1, color: palette.bodyOnCard },
  bold: { fontWeight: '600', color: palette.ink },
  actions: { flexDirection: 'row', gap: space.sm },
  join: { flex: 1 },
})

export default memo(InvitedCard)
