import { errorMessage } from '@carrot/shared/api/errorMessage'
import { useCallback, useRef, useState } from 'react'
import { Alert } from 'react-native'
import { useTranslation } from 'react-i18next'
import { useMembers } from '@carrot/shared/hooks/useMembers'
import type { MemberOut } from '@carrot/shared/types'
import { menuIcons, ROW_MENU, useContextMenu, type ContextMenuAnchor, type ContextMenuItem } from '../../components/ContextMenu'

export const useMemberActions = (householdId: string) => {
  const { t } = useTranslation()
  const { members, isLoading, remove, promote } = useMembers(householdId)
  const { openMenu } = useContextMenu()
  const [busyUserId, setBusyUserId] = useState<string | null>(null)
  const busyRef = useRef(false)

  const runExclusive = useCallback(
    async (userId: string, action: () => Promise<unknown>) => {
      if (busyRef.current) return
      busyRef.current = true
      setBusyUserId(userId)

      try {
        await action()
      } catch (e) {
        Alert.alert(t('common.somethingWentWrong'), errorMessage(e, t, 'settings.failedToSave'))
      } finally {
        busyRef.current = false
        setBusyUserId(null)
      }
    },
    [t],
  )

  const confirmRemove = useCallback(
    (member: MemberOut) => {
      const name = member.nickname || member.email

      Alert.alert(t('settings.removeFromHousehold'), t('settings.removeMemberConfirm', { name }), [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.remove'),
          style: 'destructive',
          onPress: () => void runExclusive(member.user_id, () => remove.mutateAsync(member.user_id)),
        },
      ])
    },
    [t, runExclusive, remove],
  )

  const openMemberMenu = useCallback(
    (member: MemberOut, anchor: ContextMenuAnchor) => {
      const items: ContextMenuItem[] = []

      if (member.role !== 'admin') {
        items.push({
          key: 'promote',
          label: t('settings.makeAdmin'),
          icon: menuIcons.admin,
          onPress: () => void runExclusive(member.user_id, () => promote.mutateAsync(member.user_id)),
        })
      }
      // Admins have equal standing: they can't be removed by another admin.
      if (member.role !== 'admin') {
        items.push({
          key: 'remove',
          label: t('settings.removeFromHousehold'),
          icon: menuIcons.removePerson,
          destructive: true,
          onPress: () => confirmRemove(member),
        })
      }
      if (items.length === 0) return

      openMenu({ anchor, ...ROW_MENU, title: member.nickname || member.email, items })
    },
    [t, openMenu, confirmRemove, runExclusive, promote],
  )

  return { members, isLoading, busyUserId, openMemberMenu }
}
