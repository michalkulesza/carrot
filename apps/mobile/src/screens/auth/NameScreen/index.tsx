import { useCallback, useMemo, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated from 'react-native-reanimated'
import { useTranslation } from 'react-i18next'
import Avatar from '../../../components/Avatar'
import { AppText, Button, ChoiceCard, ChoiceGroup, TextField } from '../../../components/ui'
import { useAuth } from '../../../context/AuthContext'
import { useHouseholdOptional } from '../../../context/HouseholdContext'
import { palette, space, useMotion } from '../../../theme'
import AuthStep from '../AuthStep'
import GlassLink from '../GlassLink'
import InlineError from '../InlineError'
import InvitedCard from './InvitedCard'
import { findInvitation, INVITE_CODE_MAX_LENGTH, NICKNAME_MAX_LENGTH, type HouseholdChoice } from './helpers'
import { useNameSubmit } from './useNameSubmit'

const AVATAR_SIZE = 56
const NO_INVITATIONS: never[] = []
const CHOICE_NEW: HouseholdChoice = { kind: 'new' }
const CHOICE_JOIN: HouseholdChoice = { kind: 'join' }

const NameScreen = () => {
  const { t } = useTranslation()
  const { user } = useAuth()
  const invitations = useHouseholdOptional()?.invitations ?? NO_INVITATIONS
  const { entering, exiting, layout } = useMotion()
  const { submit, submitting, error, clearError } = useNameSubmit()

  const [nickname, setNickname] = useState(user?.nickname ?? '')
  const [inviteCode, setInviteCode] = useState('')
  const [declinedInvitations, setDeclinedInvitations] = useState(false)
  const [selection, setSelection] = useState<HouseholdChoice>(CHOICE_NEW)
  const [selectedInvitationId, setSelectedInvitationId] = useState<string | null>(null)

  const showInvitations = invitations.length > 0 && !declinedInvitations
  const activeInvitationId = selectedInvitationId ?? invitations[0]?.id ?? null
  const choice: HouseholdChoice = useMemo(
    () => (showInvitations && activeInvitationId ? { kind: 'invitation', id: activeInvitationId } : selection),
    [showInvitations, activeInvitationId, selection],
  )

  const trimmedNickname = nickname.trim()
  const selectedInvitation = findInvitation(invitations, choice)
  const joinNeedsCode = choice.kind === 'join' && inviteCode.trim().length === 0
  const canSubmit = trimmedNickname.length > 0 && !joinNeedsCode

  const ctaLabel = selectedInvitation
    ? t('onboarding.name.ctaJoinNamed', { name: selectedInvitation.household_name })
    : choice.kind === 'join'
      ? t('onboarding.name.ctaJoin')
      : t('onboarding.name.cta')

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

  const handleSelectNew = useCallback(() => setSelection(CHOICE_NEW), [])
  const handleSelectJoin = useCallback(() => setSelection(CHOICE_JOIN), [])
  const handleDeclineInvitations = useCallback(() => setDeclinedInvitations(true), [])

  const handleSubmit = useCallback(
    () => submit({ nickname: trimmedNickname, choice, inviteCode, invitations }),
    [submit, trimmedNickname, choice, inviteCode, invitations],
  )

  return (
    <AuthStep>
      <View style={styles.header}>
        <Avatar name={trimmedNickname} color={palette.glassAction} size={AVATAR_SIZE} />
        <View style={styles.headerText}>
          <AppText variant="screenTitle" tone="glassInk" accessibilityRole="header">
            {t('onboarding.name.title')}
          </AppText>
          <AppText variant="subtitle" tone="glassTextSecondary">
            {t('onboarding.name.subtitle')}
          </AppText>
        </View>
      </View>
      <TextField
        variant="glass"
        label={t('onboarding.name.nameLabel')}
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
        <AppText variant="caption" tone="glassTextSecondary">
          {showInvitations ? t('onboarding.name.invitedLabel') : t('onboarding.name.householdLabel')}
        </AppText>
        {showInvitations ? (
          <>
            {invitations.map((invitation) => (
              <InvitedCard
                key={invitation.id}
                invitation={invitation}
                selected={invitation.id === activeInvitationId}
                onSelect={setSelectedInvitationId}
              />
            ))}
            <GlassLink label={t('onboarding.name.startOwn')} onPress={handleDeclineInvitations} />
          </>
        ) : (
          <ChoiceGroup accessibilityLabel={t('onboarding.name.householdLabel')}>
            <ChoiceCard
              title={t('onboarding.name.startNew')}
              subtitle={t('onboarding.name.startNewHint')}
              selected={choice.kind === 'new'}
              onPress={handleSelectNew}
            />
            <ChoiceCard
              title={t('onboarding.name.join')}
              subtitle={t('onboarding.name.joinHint')}
              selected={choice.kind === 'join'}
              onPress={handleSelectJoin}
            />
          </ChoiceGroup>
        )}
      </Animated.View>
      {choice.kind === 'join' ? (
        <Animated.View entering={entering} exiting={exiting} layout={layout}>
          <TextField
            variant="glass"
            value={inviteCode}
            onChangeText={handleInviteCodeChange}
            placeholder={t('onboarding.name.inviteCodePlaceholder')}
            accessibilityLabel={t('onboarding.name.inviteCodeLabel')}
            maxLength={INVITE_CODE_MAX_LENGTH}
            autoCapitalize="characters"
            autoCorrect={false}
            autoFocus
          />
        </Animated.View>
      ) : null}
      <InlineError message={error} />
      <Button
        label={ctaLabel}
        surface="glass"
        size="xl"
        radiusKey="option"
        disabled={!canSubmit}
        loading={submitting}
        fullWidth
        onPress={handleSubmit}
      />
    </AuthStep>
  )
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  headerText: { flex: 1, gap: space.xs },
  section: { gap: space.sm },
})

export default NameScreen
