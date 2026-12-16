import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@heroui/react'
import type { MemberOut } from '@carrot/shared/types'
import { getInitials } from '@carrot/shared/utils/initials'
import { useMembers } from '@carrot/shared/hooks/useMembers'
import type { ContextMenuEntry } from '../../../components/ContextMenu/types'
import { useAuth } from '../../../context/AuthContext'
import MoreMenuButton from '../../../components/ContextMenu/MoreMenuButton'
import SettingsCard from './SettingsCard'
import SettingsRow from './SettingsRow'
import { ICON_TRASH, ICON_USER } from './icons'

interface HouseholdMembersCardProps {
  householdId: string
}

const HouseholdMembersCard = ({ householdId }: HouseholdMembersCardProps) => {
  const { t } = useTranslation()
  const { user } = useAuth()
  const { members, isLoading, remove, promote } = useMembers(householdId)
  const [busyUserId, setBusyUserId] = useState<string | null>(null)
  const isAdmin =
    members.find((member) => member.user_id === user?.id)?.role === 'admin'

  const run = useCallback(
    async (userId: string, action: () => Promise<unknown>) => {
      if (busyUserId) return

      setBusyUserId(userId)
      try {
        await action()
      } catch (e) {
        toast.danger(
          e instanceof Error ? e.message : t('settings.failedToSave'),
          {
            timeout: 3000,
          }
        )
      } finally {
        setBusyUserId(null)
      }
    },
    [busyUserId, t]
  )

  const menuFor = (member: MemberOut): ContextMenuEntry[] => {
    const disabled = busyUserId !== null
    const promoteItem: ContextMenuEntry[] =
      member.role === 'admin'
        ? []
        : [
            {
              id: 'promote',
              label: t('settings.makeAdmin'),
              iconPath: ICON_USER,
              disabled,
              onSelect: () =>
                void run(member.user_id, () =>
                  promote.mutateAsync(member.user_id)
                ),
            },
          ]

    return [
      ...promoteItem,
      {
        id: 'remove',
        label: t('settings.removeFromHousehold'),
        iconPath: ICON_TRASH,
        destructive: true,
        disabled,
        onSelect: () =>
          void run(member.user_id, () => remove.mutateAsync(member.user_id)),
      },
    ]
  }

  return (
    <section className="flex flex-col gap-2.5">
      <h2 className="px-1 text-label-lg font-extrabold uppercase tracking-caps text-ink-tertiary">
        {t('settings.members')}
      </h2>
      <SettingsCard as="ul">
        {isLoading ? (
          <li>
            <p role="status" className="px-4.5 py-4 text-sm text-ink-tertiary">
              {t('common.loading')}
            </p>
          </li>
        ) : (
          members.map((member) => {
            const name = member.nickname || member.email.split('@')[0]
            const isYou = member.user_id === user?.id

            return (
              <li key={member.user_id}>
                <SettingsRow
                  tile={getInitials(name)}
                  title={
                    <>
                      {name}
                      {isYou && (
                        <span className="ml-1.5 font-medium text-ink-tertiary">
                          {t('settings.memberYou')}
                        </span>
                      )}
                    </>
                  }
                  sub={
                    member.role === 'admin'
                      ? t('settings.roleAdmin')
                      : t('settings.roleMember')
                  }
                  trailing={
                    isAdmin && !isYou ? (
                      <MoreMenuButton
                        label={t('settingsPage.household.memberActions', {
                          name,
                        })}
                        items={menuFor(member)}
                      />
                    ) : undefined
                  }
                />
              </li>
            )
          })
        )}
      </SettingsCard>
    </section>
  )
}

export default HouseholdMembersCard
