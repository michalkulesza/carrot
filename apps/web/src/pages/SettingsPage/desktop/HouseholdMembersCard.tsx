import { useCallback, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from '@heroui/react'
import type { MemberOut } from '@carrot/shared/types'
import { getInitials } from '@carrot/shared/utils/initials'
import { useMembers } from '@carrot/shared/hooks/useMembers'
import type { ContextMenuEntry } from '../../../components/ContextMenu/types'
import ConfirmDialog from '../../../components/ConfirmDialog'
import RegionErrorFallback from '../../../components/RegionErrorFallback'
import SkeletonRegion from '../../../components/Skeleton/SkeletonRegion'
import { useAuth } from '../../../context/useAuth'
import MoreMenuButton from '../../../components/ContextMenu/MoreMenuButton'
import SettingsCard from './SettingsCard'
import SettingsRow from './SettingsRow'
import SettingsRowSkeleton from './SettingsRowSkeleton'
import { ICON_TRASH, ICON_USER } from './icons'

interface HouseholdMembersCardProps {
  householdId: string
}

const MEMBER_SKELETON_ROWS = 2

const HouseholdMembersCard = ({ householdId }: HouseholdMembersCardProps) => {
  const { t } = useTranslation()
  const { user } = useAuth()
  const qc = useQueryClient()
  const { members, isLoading, error, remove, promote, demote } =
    useMembers(householdId)
  const [busyUserId, setBusyUserId] = useState<string | null>(null)
  const [removing, setRemoving] = useState<MemberOut | null>(null)
  const [steppingDown, setSteppingDown] = useState(false)
  const busyRef = useRef(false)
  const isAdmin =
    members.find((member) => member.user_id === user?.id)?.role === 'admin'

  const run = useCallback(
    async (userId: string, action: () => Promise<unknown>) => {
      if (busyRef.current) return

      busyRef.current = true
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
        busyRef.current = false
        setBusyUserId(null)
      }
    },
    [t]
  )

  const handleConfirmRemove = useCallback(async () => {
    if (!removing) return

    await run(removing.user_id, () => remove.mutateAsync(removing.user_id))
    setRemoving(null)
  }, [removing, run, remove])

  const handleConfirmStepDown = useCallback(async () => {
    if (!user) return

    await run(user.id, () => demote.mutateAsync(user.id))
    setSteppingDown(false)
  }, [user, run, demote])

  const handleCancelStepDown = useCallback(() => setSteppingDown(false), [])

  const handleRetry = useCallback(
    () => void qc.invalidateQueries({ queryKey: ['members', householdId] }),
    [qc, householdId]
  )

  const handleCancelRemove = useCallback(() => setRemoving(null), [])

  const menuFor = (member: MemberOut): ContextMenuEntry[] => {
    const disabled = busyUserId !== null
    if (member.user_id === user?.id) {
      return [
        {
          id: 'step-down',
          label: t('settings.stepDownAdmin'),
          iconPath: ICON_USER,
          disabled,
          onSelect: () => setSteppingDown(true),
        },
      ]
    }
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

    // Admins have equal standing: they can't be removed, only step down themselves.
    if (member.role === 'admin') return []

    return [
      ...promoteItem,
      {
        id: 'remove',
        label: t('settings.removeFromHousehold'),
        iconPath: ICON_TRASH,
        destructive: true,
        disabled,
        onSelect: () => setRemoving(member),
      },
    ]
  }

  return (
    <section className="flex flex-col gap-2.5">
      <h2 className="px-1 text-label font-extrabold uppercase tracking-caps text-ink-tertiary">
        {t('settings.members')}
      </h2>
      {isLoading ? (
        <SkeletonRegion>
          <SettingsCard>
            {Array.from({ length: MEMBER_SKELETON_ROWS }, (_, index) => (
              <SettingsRowSkeleton key={index} />
            ))}
          </SettingsCard>
        </SkeletonRegion>
      ) : error && members.length === 0 ? (
        <RegionErrorFallback onRetry={handleRetry} />
      ) : (
        <SettingsCard as="ul">
          {members.map((member) => {
            const name = member.nickname || (member.email.split('@')[0] ?? '')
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
                    isAdmin && (isYou || member.role !== 'admin') ? (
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
          })}
        </SettingsCard>
      )}
      <ConfirmDialog
        isOpen={steppingDown}
        title={t('settingsPage.household.stepDownTitle')}
        body={t('settingsPage.household.stepDownBody')}
        confirmLabel={t('settings.stepDownAdmin')}
        busy={busyUserId !== null}
        onConfirm={handleConfirmStepDown}
        onClose={handleCancelStepDown}
      />
      <ConfirmDialog
        isOpen={removing !== null}
        title={t('settingsPage.household.removeMemberTitle', {
          name: removing?.nickname || removing?.email.split('@')[0],
        })}
        body={t('settingsPage.household.removeMemberBody')}
        confirmLabel={t('common.remove')}
        busy={busyUserId !== null}
        onConfirm={handleConfirmRemove}
        onClose={handleCancelRemove}
      />
    </section>
  )
}

export default HouseholdMembersCard
