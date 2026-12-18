import { errorMessage } from '@carrot/shared/api/errorMessage'
import { useCallback, useRef, useState } from 'react'
import { useRouter } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { useQueryClient } from '@tanstack/react-query'
import { useApiClient } from '@carrot/shared/api/context'
import { joinOrEnterHousehold } from '@carrot/shared/api/joinHousehold'
import type { InvitationOut } from '@carrot/shared/types'
import { successHaptic } from '../../../components/ui/haptics'
import { useAuth, type OnboardingSummary } from '../../../context/AuthContext'
import { findInvitation, type HouseholdChoice } from './helpers'

interface SubmitInput {
  nickname: string
  choice: HouseholdChoice
  inviteCode: string
  invitations: InvitationOut[]
}

export const useNameSubmit = () => {
  const { t } = useTranslation()
  const router = useRouter()
  const api = useApiClient()
  const queryClient = useQueryClient()
  const { user, completeSignup, updateNickname, refreshUser, setOnboardingSummary } = useAuth()
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const pending = useRef(false)

  const clearError = useCallback(() => setError(null), [])

  const saveNickname = useCallback(
    async (nickname: string) => {
      if (!user) {
        await completeSignup(nickname)
        return
      }

      if (nickname !== (user.nickname ?? '')) await updateNickname(nickname)
    },
    [user, completeSignup, updateNickname],
  )

  const applyHouseholdChoice = useCallback(
    async ({ nickname, choice, inviteCode, invitations }: SubmitInput): Promise<OnboardingSummary> => {
      if (choice.kind === 'invitation') {
        const invitation = findInvitation(invitations, choice)
        await api.acceptInvitation(choice.id)

        return { householdName: invitation?.household_name ?? null, joined: true }
      }

      if (choice.kind === 'join') {
        const { active_household_id: householdId } = await joinOrEnterHousehold(api, inviteCode.trim())
        const households = await api.listHouseholds()
        const joined = households.find((household) => household.id === householdId)

        return { householdName: joined?.name ?? null, joined: true }
      }

      const household = await api.createHousehold(t('onboarding.name.kitchenName', { name: nickname }))

      return { householdName: household.name, joined: false }
    },
    [api, t],
  )

  const submit = useCallback(
    async (input: SubmitInput) => {
      if (pending.current) return

      pending.current = true
      setSubmitting(true)
      setError(null)

      try {
        await saveNickname(input.nickname)
        const summary = await applyHouseholdChoice(input)

        await refreshUser()
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['households'] }),
          queryClient.invalidateQueries({ queryKey: ['invitations'] }),
        ])
        setOnboardingSummary(summary)
        successHaptic()
        router.replace('/(auth)/ai-consent')
      } catch (e) {
        setError(errorMessage(e, t, 'onboarding.name.error'))
      } finally {
        pending.current = false
        setSubmitting(false)
      }
    },
    [saveNickname, applyHouseholdChoice, refreshUser, queryClient, setOnboardingSummary, router, t],
  )

  return { submit, submitting, error, clearError }
}
