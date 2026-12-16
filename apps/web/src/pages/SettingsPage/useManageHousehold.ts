import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@heroui/react'
import type { HouseholdOut } from '@carrot/shared/types'
import { useMembers } from '@carrot/shared/hooks/useMembers'
import {
  inviteUser,
  leaveHousehold,
  rotateInviteCode,
  updateHousehold,
} from '../../api/client'
import { useAuth } from '../../context/AuthContext'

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
  } = useMembers(isOpen ? household.id : null)
  const [name, setName] = useState(household.name)
  const [color, setColor] = useState(household.color)
  const [inviteCode, setInviteCode] = useState(household.invite_code)
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviting, setInviting] = useState(false)
  const [saving, setSaving] = useState(false)
  const [rotating, setRotating] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [confirmLeave, setConfirmLeave] = useState(false)
  const [busyUserId, setBusyUserId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [inviteError, setInviteError] = useState<string | null>(null)
  const savingRef = useRef(false)
  const invitingRef = useRef(false)
  const rotatingRef = useRef(false)
  const leavingRef = useRef(false)
  const leaveButtonRef = useRef<HTMLButtonElement>(null)
  const cancelLeaveRef = useRef<HTMLButtonElement>(null)
  const previousConfirmLeaveRef = useRef(false)

  const currentMember = members.find((m) => m.user_id === user?.id)
  const isAdmin = currentMember?.role === 'admin'

  useEffect(() => {
    if (!isOpen) return
    setName(household.name)
    setColor(household.color)
    setInviteCode(household.invite_code)
    setInviteEmail('')
    setError(null)
    setInviteError(null)
    setConfirmLeave(false)
  }, [isOpen, household.name, household.color, household.invite_code])

  // Swapping the "Leave" button for the confirmation would drop focus: move it to the new step,
  // and back to "Leave" if the user cancels.
  useEffect(() => {
    if (previousConfirmLeaveRef.current === confirmLeave) return

    previousConfirmLeaveRef.current = confirmLeave
    if (confirmLeave) cancelLeaveRef.current?.focus()
    else leaveButtonRef.current?.focus()
  }, [confirmLeave])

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
      setInviteError(
        e instanceof Error ? e.message : t('settings.invitationFailed')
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
      onChanged()
    } catch (e) {
      setError(e instanceof Error ? e.message : t('settings.failedToSave'))
    } finally {
      rotatingRef.current = false
      setRotating(false)
    }
  }, [household.id, onChanged, t])

  const handleRemoveMember = useCallback(
    async (userId: string) => {
      setBusyUserId(userId)
      try {
        await remove.mutateAsync(userId)
      } catch (e) {
        setError(e instanceof Error ? e.message : t('settings.failedToSave'))
      } finally {
        setBusyUserId(null)
      }
    },
    [remove, t]
  )

  const handlePromoteMember = useCallback(
    async (userId: string) => {
      setBusyUserId(userId)
      try {
        await promote.mutateAsync(userId)
      } catch (e) {
        setError(e instanceof Error ? e.message : t('settings.failedToSave'))
      } finally {
        setBusyUserId(null)
      }
    },
    [promote, t]
  )

  const handleLeave = useCallback(async () => {
    if (leavingRef.current) return

    leavingRef.current = true
    setLeaving(true)
    try {
      await leaveHousehold(household.id)
      toast(t('settings.leftHousehold'), { timeout: 3000 })
      onChanged()
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : t('settings.leaveFailed'))
      leavingRef.current = false
      setLeaving(false)
    }
  }, [household.id, onChanged, onClose, t])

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
    leaving,
    confirmLeave,
    setConfirmLeave,
    busyUserId,
    error,
    inviteError,
    leaveButtonRef,
    cancelLeaveRef,
    handleSave,
    handleInvite,
    handleCopyCode,
    handleRotateCode,
    handleRemoveMember,
    handlePromoteMember,
    handleLeave,
  }
}
