import { useQuery } from '@tanstack/react-query'
import { useApiClient } from '@carrot/shared/api/context'
import type { InvitationOut } from '@carrot/shared/types'
import { useAuth } from '../../../context/AuthContext'
import { useHouseholdOptional } from '../../../context/HouseholdContext'

const NO_INVITATIONS: InvitationOut[] = []

export const useOnboardingInvitations = (): InvitationOut[] => {
  const api = useApiClient()
  const { user, signupToken } = useAuth()
  const householdInvitations = useHouseholdOptional()?.invitations ?? NO_INVITATIONS

  const { data } = useQuery({
    queryKey: ['signup-invitations', signupToken],
    queryFn: () => api.listSignupInvitations(signupToken ?? ''),
    enabled: !user && !!signupToken,
  })

  if (user) return householdInvitations

  return data ?? NO_INVITATIONS
}
