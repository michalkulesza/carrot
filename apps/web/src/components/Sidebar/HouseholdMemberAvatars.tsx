import { useMembers } from '@carrot/shared/hooks/useMembers'
import type { MemberOut } from '@carrot/shared/types'
import { getInitials } from '@carrot/shared/utils/initials'

interface HouseholdMemberAvatarsProps {
  householdId: string
}

const MAX_VISIBLE = 3
const MEMBER_COLORS = ['bg-member-a', 'bg-member-b', 'bg-member-c']
const AVATAR_CLASS =
  'flex h-5 w-5 items-center justify-center rounded-full border-2 border-sidebar-ring text-[8px] font-extrabold text-white'

const getMemberName = (member: MemberOut) => member.nickname ?? member.email

const HouseholdMemberAvatars = ({
  householdId,
}: HouseholdMemberAvatarsProps) => {
  const { members } = useMembers(householdId)
  const visible = members.slice(0, MAX_VISIBLE)
  const hidden = members.slice(MAX_VISIBLE)
  const hiddenNames = hidden.map(getMemberName).join(', ')

  if (members.length === 0) return null

  return (
    <span aria-hidden="true" className="flex -space-x-1.5">
      {visible.map((member, index) => (
        <span
          key={member.user_id}
          title={getMemberName(member)}
          className={`${AVATAR_CLASS} ${MEMBER_COLORS[index % MEMBER_COLORS.length]}`}
        >
          {getInitials(getMemberName(member))}
        </span>
      ))}
      {hidden.length > 0 && (
        <span title={hiddenNames} className={`${AVATAR_CLASS} bg-sidebar-icon`}>
          +{hidden.length}
        </span>
      )}
    </span>
  )
}

export default HouseholdMemberAvatars
