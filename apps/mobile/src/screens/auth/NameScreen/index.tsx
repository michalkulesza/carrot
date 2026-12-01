import { useCallback, useMemo, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated from 'react-native-reanimated'
import { useTranslation } from 'react-i18next'
import Avatar from '../../../components/Avatar'
import { AppText, Button, TextField } from '../../../components/ui'
import { useAuth } from '../../../context/AuthContext'
import { palette, space, useMotion } from '../../../theme'
import AuthLink from '../AuthLink'
import AuthStep from '../AuthStep'
import InlineError from '../InlineError'
import StepHeader from '../StepHeader'
import InvitedCard from './InvitedCard'
import { INVITE_CODE_MAX_LENGTH, NICKNAME_MAX_LENGTH, type HouseholdChoice } from './helpers'
import { useNameSubmit } from './useNameSubmit'
import { useOnboardingInvitations } from './useOnboardingInvitations'

const AVATAR_SIZE = 64
const CHOICE_NEW: HouseholdChoice = { kind: 'new' }
const CHOICE_JOIN: HouseholdChoice = { kind: 'join' }

const NameScreen = () => {
  const { t } = useTranslation()
  const { user } = useAuth()
  const invitations = useOnboardingInvitations()
  const { layout } = useMotion()
  const { submit, submitting, error, clearError } = useNameSubmit()

  const [nickname, setNickname] = useState(user?.nickname ?? '')
  const [inviteCode, setInviteCode] = useState('')
  const [declinedInvitations, setDeclinedInvitations] = useState(false)
  const [pendingChoice, setPendingChoice] = useState<HouseholdChoice | null>(null)

  const showInvitations = invitations.length > 0 && !declinedInvitations
  const trimmedNickname = nickname.trim()
  const hasNickname = trimmedNickname.length > 0
  const hasInviteCode = inviteCode.trim().length > 0

  const pendingInvitationId = pendingChoice?.kind === 'invitation' ? pendingChoice.id : null
  const submittingNew = submitting && pendingChoice?.kind === 'new'
  const submittingJoin = submitting && pendingChoice?.kind === 'join'

  const handleNicknameChange = useCallback(
    (value: string) => {
      setNickname(value)
      clearError()
    },
    [clearError],
  )

  const handleInviteCodeChange = useCallback(
    (value: string) => {
      setInviteCode(value.toUpperCase())
      clearError()
    },
    [clearError],
  )

  const handleDeclineInvitations = useCallback(() => setDeclinedInvitations(true), [])

  const submitChoice = useCallback(
    (choice: HouseholdChoice) => {
      if (submitting || !hasNickname) return

      setPendingChoice(choice)
      void submit({ nickname: trimmedNickname, choice, inviteCode, invitations })
    },
    [submitting, hasNickname, submit, trimmedNickname, inviteCode, invitations],
  )

  const handleJoinInvitation = useCallback(
    (id: string) => submitChoice({ kind: 'invitation', id }),
    [submitChoice],
  )
  const handleCreateHousehold = useCallback(() => submitChoice(CHOICE_NEW), [submitChoice])
  const handleJoinWithCode = useCallback(() => {
    if (hasInviteCode) submitChoice(CHOICE_JOIN)
  }, [hasInviteCode, submitChoice])

  const invitationCards = useMemo(
    () =>
      invitations.map((invitation) => (
        <InvitedCard
          key={invitation.id}
          invitation={invitation}
          disabled={!hasNickname || (submitting && pendingInvitationId !== invitation.id)}
          loading={submitting && pendingInvitationId === invitation.id}
          onJoin={handleJoinInvitation}
          onDecline={handleDeclineInvitations}
        />
      )),
    [invitations, hasNickname, submitting, pendingInvitationId, handleJoinInvitation, handleDeclineInvitations],
  )

  return (
    <AuthStep>
      <StepHeader title={t('onboarding.name.title')} subtitle={t('onboarding.name.subtitle')} />
      <View style={styles.identity}>
        <Avatar name={trimmedNickname} color={palette.tint} textColor={palette.actionText} size={AVATAR_SIZE} />
        <AppText variant="meta" tone="textSecondary" style={styles.caption}>
          {t('onboarding.name.avatarCaption')}
        </AppText>
      </View>
      <TextField
        label={t('auth.nickname')}
        value={nickname}
        onChangeText={handleNicknameChange}
        placeholder={t('onboarding.name.namePlaceholder')}
        maxLength={NICKNAME_MAX_LENGTH}
        autoCapitalize="words"
        autoCorrect={false}
        autoComplete="name"
        textContentType="nickname"
        returnKeyType="done"
      />
      <Animated.View layout={layout} style={styles.section}>
        {showInvitations ? (
          <View style={styles.invitations}>
            <AppText variant="caption" tone="textSecondary">
              {t('onboarding.name.invitedLabel')}
            </AppText>
            {invitationCards}
          </View>
        ) : (
          <Button
            label={t('onboarding.name.createHousehold')}
            size="xl"
            radiusKey="option"
            disabled={!hasNickname || (submitting && !submittingNew)}
            loading={submittingNew}
            fullWidth
            onPress={handleCreateHousehold}
          />
        )}
        <View style={styles.invitations}>
          <AppText variant="caption" tone="textSecondary">
            {t('onboarding.name.haveCode')}
          </AppText>
          <View style={styles.codeRow}>
            <View style={styles.codeField}>
              <TextField
                value={inviteCode}
                onChangeText={handleInviteCodeChange}
                placeholder={t('onboarding.name.inviteCodePlaceholder')}
                accessibilityLabel={t('onboarding.name.inviteCodeLabel')}
                maxLength={INVITE_CODE_MAX_LENGTH}
                autoCapitalize="characters"
                autoCorrect={false}
                returnKeyType="done"
              />
            </View>
            <Button
              label={t('onboarding.name.join')}
              size="xl"
              radiusKey="field"
              disabled={!hasNickname || !hasInviteCode || (submitting && !submittingJoin)}
              loading={submittingJoin}
              onPress={handleJoinWithCode}
            />
          </View>
        </View>
        {showInvitations ? (
          <View style={styles.ownLink}>
            <AuthLink label={t('onboarding.name.createOwnInstead')} onPress={handleDeclineInvitations} />
          </View>
        ) : (
          <AppText variant="meta" tone="textTertiary">
            {t('onboarding.name.invitesHint')}
          </AppText>
        )}
      </Animated.View>
      <InlineError message={error} />
    </AuthStep>
  )
}

const styles = StyleSheet.create({
  identity: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  caption: { flex: 1 },
  section: { gap: space.xl },
  invitations: { gap: space.sm },
  codeRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  codeField: { flex: 1 },
  ownLink: { alignItems: 'center' },
})

export default NameScreen
