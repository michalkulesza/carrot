import { useQueries } from '@tanstack/react-query'
import { listMembers } from '../../../api/client'
import { useAuth } from '../../../context/AuthContext'
import { useHousehold } from '../../../context/HouseholdContext'

/** What deleting the account does to each household: wiped (only member) or handed to the longest-standing member (only admin). */
export const useDeletionImpact = () => {
  const { user } = useAuth()
  const { households } = useHousehold()
  const shared = households.filter((household) => household.member_count > 1)
  const memberQueries = useQueries({
    queries: shared.map((household) => ({
      queryKey: ['members', household.id],
      queryFn: () => listMembers(household.id),
    })),
  })
  const isLoading = memberQueries.some((query) => query.isLoading)

  const deleted = households.filter((household) => household.member_count <= 1)
  const handedOver = shared.filter((household, index) => {
    const members = memberQueries[index]?.data
    if (!members) return false
    const mine = members.find((member) => member.user_id === user?.id)
    const otherAdmins = members.filter(
      (member) => member.role === 'admin' && member.user_id !== user?.id
    )

    return mine?.role === 'admin' && otherAdmins.length === 0
  })

  return { deleted, handedOver, isLoading }
}
