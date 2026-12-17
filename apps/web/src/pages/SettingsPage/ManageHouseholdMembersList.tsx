import { useTranslation } from 'react-i18next'
import { Button } from '@heroui/react'
import type { MemberOut } from '@carrot/shared/types'

interface ManageHouseholdMembersListProps {
  loading: boolean
  members: MemberOut[]
  isAdmin: boolean
  currentUserId: string | undefined
  busyUserId: string | null
  onRemove: (userId: string) => void
  onPromote: (userId: string) => void
  onStepDown: () => void
}

const ManageHouseholdMembersList = ({
  loading,
  members,
  isAdmin,
  currentUserId,
  busyUserId,
  onRemove,
  onPromote,
  onStepDown,
}: ManageHouseholdMembersListProps) => {
  const { t } = useTranslation()

  if (loading) {
    return <p className="text-sm text-ink-tertiary">{t('common.loading')}</p>
  }

  return (
    <ul className="flex flex-col gap-1">
      {members.map((m) => {
        const memberName = m.nickname || m.email

        return (
          <li
            key={m.user_id.toString()}
            className="text-sm flex items-center gap-2"
          >
            <span
              aria-hidden="true"
              className="w-6 h-6 rounded-full bg-control-hover flex items-center justify-center text-xs font-semibold uppercase shrink-0"
            >
              {memberName[0]}
            </span>
            <span className="truncate">{memberName}</span>
            {m.role === 'admin' && (
              <span className="text-micro font-semibold uppercase tracking-wide text-action-ink bg-action-tint rounded-full px-2 py-0.5 shrink-0">
                {t('settings.admin')}
              </span>
            )}
            {isAdmin && m.user_id === currentUserId && m.role === 'admin' && (
              <div className="ml-auto flex items-center gap-1 shrink-0">
                <Button
                  size="sm"
                  variant="tertiary"
                  isPending={busyUserId === m.user_id}
                  onPress={onStepDown}
                >
                  {t('settings.stepDownAdmin')}
                </Button>
              </div>
            )}
            {isAdmin && m.user_id !== currentUserId && (
              <div className="ml-auto flex items-center gap-1 shrink-0">
                {m.role !== 'admin' && (
                  <Button
                    size="sm"
                    variant="tertiary"
                    isPending={busyUserId === m.user_id}
                    onPress={() => onPromote(m.user_id)}
                    aria-label={`${t('settings.makeAdmin')}: ${memberName}`}
                  >
                    {t('settings.makeAdmin')}
                  </Button>
                )}
                {m.role !== 'admin' && (
                  <Button
                    size="sm"
                    variant="danger-soft"
                    isPending={busyUserId === m.user_id}
                    onPress={() => onRemove(m.user_id)}
                    aria-label={`${t('common.remove')}: ${memberName}`}
                  >
                    {t('common.remove')}
                  </Button>
                )}
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}

export default ManageHouseholdMembersList
