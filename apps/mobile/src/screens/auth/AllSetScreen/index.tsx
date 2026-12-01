import { useCallback, useMemo } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import Animated, { useReducedMotion, ZoomIn } from 'react-native-reanimated'
import { SymbolView } from 'expo-symbols'
import * as Notifications from 'expo-notifications'
import { Trans, useTranslation } from 'react-i18next'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useApiClient } from '@carrot/shared/api/context'
import { AppText, AvatarStack, Button } from '../../../components/ui'
import { successHaptic } from '../../../components/ui/haptics'
import { useAuth } from '../../../context/AuthContext'
import { palette, settleSpring, space, typography } from '../../../theme'
import AuthStep from '../AuthStep'
import AuthLink from '../AuthLink'
import { buildAvatarItems } from './helpers'

const TICK_SIZE = 56
const TICK_DELAY = 200
const AVATAR_SIZE = 48
const TICK_ENTERING = ZoomIn.delay(TICK_DELAY).springify().damping(settleSpring.damping / 2).stiffness(settleSpring.stiffness)
const NOTIFICATION_QUERY_KEY = ['notification-permission']

const AllSetScreen = () => {
  const { t } = useTranslation()
  const api = useApiClient()
  const queryClient = useQueryClient()
  const reduceMotion = useReducedMotion()
  const { user, onboardingSummary, finishOnboarding } = useAuth()

  const householdId = user?.active_household_id ?? null
  const displayName = user?.nickname || user?.email.split('@')[0] || ''

  const { data: members } = useQuery({
    queryKey: ['household-members', householdId],
    queryFn: () => api.listMembers(householdId as string),
    enabled: householdId !== null,
  })
  const { data: notificationsGranted } = useQuery({
    queryKey: NOTIFICATION_QUERY_KEY,
    queryFn: async () => (await Notifications.getPermissionsAsync()).status === 'granted',
  })

  const avatars = useMemo(
    () => buildAvatarItems(members, { id: user?.id ?? '', name: displayName }),
    [members, user?.id, displayName],
  )

  const handleStart = useCallback(() => {
    successHaptic()
    finishOnboarding()
  }, [finishOnboarding])

  const handleEnableNotifications = useCallback(async () => {
    await Notifications.requestPermissionsAsync()
    await queryClient.invalidateQueries({ queryKey: NOTIFICATION_QUERY_KEY })
  }, [queryClient])

  const householdName = onboardingSummary?.householdName ?? null
  const messageKey = onboardingSummary?.joined ? 'onboarding.allSet.joined' : 'onboarding.allSet.created'

  const footer = (
    <>
      <Button
        label={t('onboarding.allSet.start')}
        size="xl"
        radiusKey="option"
        fullWidth
        onPress={handleStart}
      />
      {notificationsGranted === false ? (
        <View style={styles.link}>
          <AuthLink label={t('onboarding.allSet.notifications')} onPress={handleEnableNotifications} />
        </View>
      ) : null}
    </>
  )

  return (
    <AuthStep footer={footer} centered>
      <View style={styles.hero}>
        <AvatarStack items={avatars} size={AVATAR_SIZE} />
        <Animated.View entering={reduceMotion ? undefined : TICK_ENTERING} accessible={false}>
          <SymbolView name="checkmark.circle.fill" size={TICK_SIZE} tintColor={palette.successCheck} />
        </Animated.View>
      </View>
      <AppText variant="recipeTitle" accessibilityRole="header">
        {t('onboarding.allSet.title', { name: displayName })}
      </AppText>
      {householdName ? (
        <Text style={[typography.body, styles.message]}>
          <Trans
            i18nKey={messageKey}
            values={{ household: householdName }}
            components={{ bold: <Text style={styles.bold} /> }}
          />
        </Text>
      ) : null}
    </AuthStep>
  )
}

const styles = StyleSheet.create({
  hero: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginTop: space.xl },
  message: { color: palette.textSecondary },
  bold: { fontWeight: '600', color: palette.ink },
  link: { alignItems: 'center' },
})

export default AllSetScreen
