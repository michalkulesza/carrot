import { useMembers } from '@carrot/shared/hooks/useMembers'
import type { MemberOut } from '@carrot/shared/types'
import Avatar from '../Avatar'

interface HouseholdMemberAvatarsProps {
  householdId: string
}

const MAX_VISIBLE = 3
const MEMBER_COLORS = [
  'bg-member-a text-member-ink',
  'bg-member-b text-member-ink',
  'bg-member-c text-member-ink',
]
const AVATAR_CLASS = 'border-2 border-surface-raised'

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
        <Avatar
          key={member.user_id}
          name={getMemberName(member)}
          colorClassName={MEMBER_COLORS[index % MEMBER_COLORS.length]}
          size="xs"
          className={AVATAR_CLASS}
          decorative
        />
      ))}
      {hidden.length > 0 && (
        <Avatar
          name={hiddenNames}
          label={`+${hidden.length}`}
          colorClassName="bg-sidebar-icon text-member-ink"
          size="xs"
          className={AVATAR_CLASS}
          decorative
        />
      )}
    </span>
  )
}

export default HouseholdMemberAvatars
