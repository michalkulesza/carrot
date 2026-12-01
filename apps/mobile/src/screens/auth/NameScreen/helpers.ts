import type { InvitationOut } from '@carrot/shared/types'

export const NICKNAME_MAX_LENGTH = 50
export const INVITE_CODE_MAX_LENGTH = 16

export type HouseholdChoice = { kind: 'new' } | { kind: 'join' } | { kind: 'invitation'; id: string }

export const findInvitation = (invitations: InvitationOut[], choice: HouseholdChoice): InvitationOut | null =>
  choice.kind === 'invitation' ? (invitations.find((invitation) => invitation.id === choice.id) ?? null) : null

export const inviterName = (invitation: InvitationOut): string =>
  invitation.invited_by_nickname || invitation.invited_by_email
