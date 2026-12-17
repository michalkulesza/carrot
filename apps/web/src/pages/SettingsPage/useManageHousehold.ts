import { useCallback, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@heroui/react'
import type { HouseholdOut } from '@carrot/shared/types'
import type { MemberOut } from '@carrot/shared/types'
import { getRateLimitMessage } from '@carrot/shared/api/errors'
import { useMembers } from '@carrot/shared/hooks/useMembers'
import { inviteUser, rotateInviteCode, updateHousehold } from '../../api/client'
import { useAuth } from '../../context/useAuth'

interface UseManageHouseholdArgs {
  household: HouseholdOut
  isOpen: boolean
  onClose: () => void
  onChanged: () => void
}

/** State and actions behind the "Manage household" dialog: edit, invite, rotate code, members, leave. */
export const useManageHousehold = ({
  household,
  isOpen,
  onClose,
  onChanged,
}: UseManageHouseholdArgs) => {
  const { t } = useTranslation()
  const { user } = useAuth()
  const {
    members,
    isLoading: membersLoading,
    remove,
    promote,
    demote,
  } = useMembers(isOpen ? household.id : null)
  const [name, setName] = useState(household.name)
  const [color, setColor] = useState(household.color)
  const [inviteCode, setInviteCode] = useState(household.invite_code)
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviting, setInviting] = useState(false)
  const [saving, setSaving] = useState(false)
  const [rotating, setRotating] = useState(false)
  const [confirmLeave, setConfirmLeave] = useState(false)
  const [confirmRotate, setConfirmRotate] = useState(false)
  const [memberToRemove, setMemberToRemove] = useState<MemberOut | null>(null)
  const [confirmStepDown, setConfirmStepDown] = useState(false)
  const [busyUserId, setBusyUserId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [inviteError, setInviteError] = useState<string | null>(null)
  const savingRef = useRef(false)
  const invitingRef = useRef(false)
  const rotatingRef = useRef(false)
  const memberBusyRef = useRef(false)

  const currentMember = members.find((m) => m.user_id === user?.id)
  const isAdmin = currentMember?.role === 'admin'

  // Re-seed the form whenever the dialog opens or the household's saved values change.
  const seedKey = JSON.stringify([
    isOpen,
    household.name,
    household.color,
    household.invite_code,
  ])
  const [prevSeedKey, setPrevSeedKey] = useState(seedKey)
  if (seedKey !== prevSeedKey) {
    setPrevSeedKey(seedKey)
    if (isOpen) {
      setName(household.name)
      setColor(household.color)
      setInviteCode(household.invite_code)
      setInviteEmail('')
      setError(null)
      setInviteError(null)
      setConfirmLeave(false)
      setConfirmRotate(false)
      setMemberToRemove(null)
      setConfirmStepDown(false)
    }
  }

  const handleSave = useCallback(async () => {
    if (savingRef.current) return

    savingRef.current = true
    setSaving(true)
    setError(null)
    try {
      await updateHousehold(household.id, {
        name: name.trim() || household.name,
        color,
      })
      toast.success(t('settings.saved'), { timeout: 2000 })
      onChanged()
    } catch (e) {
      setError(e instanceof Error ? e.message : t('settings.failedToSave'))
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }, [household.id, household.name, name, color, onChanged, t])

  const handleInvite = useCallback(async () => {
    if (!inviteEmail.trim() || invitingRef.current) return

    invitingRef.current = true
    setInviting(true)
    setInviteError(null)
    try {
      await inviteUser(household.id, inviteEmail.trim())
      toast.success(t('settings.invitationSent'), { timeout: 3000 })
      setInviteEmail('')
    } catch (e) {
      const rateLimit = getRateLimitMessage(e)
      setInviteError(
        rateLimit
          ? t(rateLimit.key, rateLimit.params)
          : e instanceof Error
            ? e.message
            : t('settings.invitationFailed')
      )
    } finally {
      invitingRef.current = false
      setInviting(false)
    }
  }, [household.id, inviteEmail, t])

  const handleCopyCode = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(inviteCode)
      toast.success(t('settings.codeCopied'), { timeout: 2000 })
    } catch {
      toast.danger(t('a11y.account.copyFailed'))
    }
  }, [inviteCode, t])

  const handleRotateCode = useCallback(async () => {
    if (rotatingRef.current) return

    rotatingRef.current = true
    setRotating(true)
    setError(null)
    try {
      const updated = await rotateInviteCode(household.id)
      setInviteCode(updated.invite_code)
      setConfirmRotate(false)
      onChanged()
    } catch (e) {
      setError(e instanceof Error ? e.message : t('settings.failedToSave'))
    } finally {
      rotatingRef.current = false
      setRotating(false)
    }
  }, [household.id, onChanged, t])

  const runMemberAction = useCallback(
    async (userId: string, action: () => Promise<unknown>) => {
      if (memberBusyRef.current) return

      memberBusyRef.current = true
      setBusyUserId(userId)
      try {
        await action()
      } catch (e) {
        setError(e instanceof Error ? e.message : t('settings.failedToSave'))
      } finally {
        memberBusyRef.current = false
        setBusyUserId(null)
      }
    },
    [t]
  )

  const handleRequestRemoveMember = useCallback(
    (userId: string) =>
      setMemberToRemove(members.find((m) => m.user_id === userId) ?? null),
    [members]
  )

  const handleConfirmRemoveMember = useCallback(async () => {
    if (!memberToRemove) return

    await runMemberAction(memberToRemove.user_id, () =>
      remove.mutateAsync(memberToRemove.user_id)
    )
    setMemberToRemove(null)
  }, [memberToRemove, runMemberAction, remove])

  const handlePromoteMember = useCallback(
    (userId: string) =>
      runMemberAction(userId, () => promote.mutateAsync(userId)),
    [runMemberAction, promote]
  )

  const handleConfirmStepDown = useCallback(async () => {
    if (!user) return

    await runMemberAction(user.id, () => demote.mutateAsync(user.id))
    setConfirmStepDown(false)
  }, [user, runMemberAction, demote])

  const handleLeft = useCallback(() => {
    onChanged()
    onClose()
  }, [onChanged, onClose])

  return {
    members,
    membersLoading,
    isAdmin,
    currentUserId: user?.id,
    name,
    setName,
    color,
    setColor,
    inviteCode,
    inviteEmail,
    setInviteEmail,
    inviting,
    saving,
    rotating,
    confirmLeave,
    setConfirmLeave,
    confirmRotate,
    setConfirmRotate,
    memberToRemove,
    setMemberToRemove,
    busyUserId,
    error,
    inviteError,
    handleSave,
    handleInvite,
    handleCopyCode,
    handleRotateCode,
    handleRequestRemoveMember,
    handleConfirmRemoveMember,
    handlePromoteMember,
    confirmStepDown,
    setConfirmStepDown,
    handleConfirmStepDown,
    handleLeft,
  }
}
