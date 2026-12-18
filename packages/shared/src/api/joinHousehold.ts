import type { ApiClient } from './client'
import { ApiError } from './errors'

const ALREADY_MEMBER_DETAIL = 'Already a member of this household'

type JoinApi = Pick<ApiClient, 'joinHouseholdByCode' | 'listHouseholds' | 'switchHousehold'>

const normalizeInviteCode = (code: string) => code.trim().toUpperCase().replace(/-/g, '')

/**
 * Joins by invite code. Someone who already belongs to that household (a repeated tap, or an app that didn't know yet)
 * is taken into it instead of being refused, so every call ends with the household active.
 */
export const joinOrEnterHousehold = async (
  api: JoinApi,
  code: string,
): Promise<{ active_household_id: string }> => {
  try {
    return await api.joinHouseholdByCode(code)
  } catch (error) {
    if (!(error instanceof ApiError) || error.message !== ALREADY_MEMBER_DETAIL) throw error

    const households = await api.listHouseholds()
    const inviteCode = normalizeInviteCode(code)
    const household = households.find((candidate) => normalizeInviteCode(candidate.invite_code) === inviteCode)
    if (!household) throw error

    await api.switchHousehold(household.id)

    return { active_household_id: household.id }
  }
}
