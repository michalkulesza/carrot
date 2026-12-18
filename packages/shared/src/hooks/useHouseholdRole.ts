import { useMembers } from './useMembers'

/** Whether the user is an admin of the household. Not an admin while the members load or if loading fails. */
export const useHouseholdRole = (householdId: string | null, userId: string | undefined) => {
  const { members, isLoading } = useMembers(householdId)
  const isAdmin = !!userId && members.some((member) => member.user_id === userId && member.role === 'admin')

  return { isAdmin, isLoading }
}
