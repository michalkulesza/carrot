import type { MemberOut } from '@carrot/shared/types'
import type { AvatarStackItem } from '../../../components/ui'
import { palette } from '../../../theme'

const MAX_AVATARS = 4
const AVATAR_COLORS = [palette.action, palette.avatarHousehold, palette.successCheck, palette.actionText]

export const buildAvatarItems = (
  members: MemberOut[] | undefined,
  self: { id: string; name: string },
): AvatarStackItem[] => {
  const others = (members ?? []).filter((member) => member.user_id !== self.id)
  const people = [{ id: self.id, name: self.name }, ...others.map((member) => ({
    id: member.user_id,
    name: member.nickname || member.email,
  }))]

  return people.slice(0, MAX_AVATARS).map((person, index) => ({ ...person, color: AVATAR_COLORS[index % AVATAR_COLORS.length] }))
}
