import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Button,
  ModalBody,
  ModalContainer,
  ModalDialog,
  ModalFooter,
  ModalHeader,
} from '@heroui/react'
import { Copy, RefreshCw } from 'react-feather'
import type { HouseholdOut } from '@carrot/shared/types'
import Modal from '../../components/AnimatedModal'
import ConfirmDialog from '../../components/ConfirmDialog'
import ModalTitle from '../../components/ModalTitle'
import { FIELD_FOCUS_RING } from '../../utils/focusRing'
import ColorSwatchPicker from './ColorSwatchPicker'
import LeaveHouseholdModal from './desktop/LeaveHouseholdModal'
import ManageHouseholdMembersList from './ManageHouseholdMembersList'
import { useManageHousehold } from './useManageHousehold'

interface ManageHouseholdModalProps {
  household: HouseholdOut
  isOpen: boolean
  onClose: () => void
  onChanged: () => void
}

const ManageHouseholdModal = ({
  household,
  isOpen,
  onClose,
  onChanged,
}: ManageHouseholdModalProps) => {
  const { t } = useTranslation()
  const {
    membersLoading,
    members,
    isAdmin,
    currentUserId,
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
  } = useManageHousehold({ household, isOpen, onClose, onChanged })
  const busy = saving || inviting || rotating || busyUserId !== null
  const handleOpenChange = useCallback(
    (open: boolean) => {
      if (!open && !busy) onClose()
    },
    [busy, onClose]
  )
  const handleLeaveOpen = useCallback(
    () => setConfirmLeave(true),
    [setConfirmLeave]
  )
  const handleLeaveClose = useCallback(
    () => setConfirmLeave(false),
    [setConfirmLeave]
  )
  const handleRotateOpen = useCallback(
    () => setConfirmRotate(true),
    [setConfirmRotate]
  )
  const handleRotateClose = useCallback(
    () => setConfirmRotate(false),
    [setConfirmRotate]
  )
  const handleRemoveClose = useCallback(
    () => setMemberToRemove(null),
    [setMemberToRemove]
  )
  const handleRequestStepDown = useCallback(
    () => setConfirmStepDown(true),
    [setConfirmStepDown]
  )
  const handleStepDownClose = useCallback(
    () => setConfirmStepDown(false),
    [setConfirmStepDown]
  )
  const removeName = memberToRemove?.nickname || memberToRemove?.email

  return (
    <Modal isOpen={isOpen} onOpenChange={handleOpenChange}>
      <ModalContainer size="sm" className="!rounded-xl overflow-hidden">
        <ModalDialog>
          <ModalHeader>
            <ModalTitle>{t('settings.manageHousehold')}</ModalTitle>
          </ModalHeader>
          <ModalBody className="flex flex-col gap-5">
            {isAdmin ? (
              <>
                <div className="flex flex-col gap-2">
                  <label
                    htmlFor="manage-household-name"
                    className="text-xs font-semibold uppercase tracking-wide text-ink-tertiary"
                  >
                    {t('settings.nameLabel')}
                  </label>
                  <input
                    id="manage-household-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className={`px-3 py-1.5 text-input md:text-sm rounded-lg border border-input-border ${FIELD_FOCUS_RING}`}
                  />
                </div>

                <div className="flex flex-col gap-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-tertiary">
                    {t('settings.colorLabel')}
                  </h3>
                  <ColorSwatchPicker
                    value={color}
                    onChange={setColor}
                    ariaLabel={t('settings.colorLabel')}
                    size="sm"
                  />
                </div>

                <Button
                  size="sm"
                  variant="secondary"
                  onPress={handleSave}
                  isPending={saving}
                >
                  {t('settings.saveChanges')}
                </Button>
              </>
            ) : (
              <div className="flex flex-col gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-tertiary">
                  {t('settings.nameLabel')}
                </h3>
                <p className="break-words text-sm font-medium">
                  {household.name}
                </p>
              </div>
            )}

            <div className="flex flex-col gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-tertiary">
                {t('settings.inviteCode')}
              </h3>
              <div className="flex items-center gap-2">
                <span className="font-mono text-subtitle tracking-widest px-3 py-1.5 rounded-lg bg-control flex-1 text-center">
                  {inviteCode}
                </span>
                <Button
                  size="sm"
                  variant="secondary"
                  onPress={handleCopyCode}
                  aria-label={t('common.copy')}
                >
                  <Copy size={14} aria-hidden="true" />
                </Button>
                {isAdmin && (
                  <Button
                    size="sm"
                    variant="secondary"
                    isPending={rotating}
                    onPress={handleRotateOpen}
                    aria-label={t('settingsPage.household.newCode')}
                  >
                    <RefreshCw size={14} aria-hidden="true" />
                  </Button>
                )}
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-tertiary">
                {t('settings.members')}
              </h3>
              <ManageHouseholdMembersList
                loading={membersLoading}
                members={members}
                isAdmin={isAdmin}
                currentUserId={currentUserId}
                busyUserId={busyUserId}
                onRemove={handleRequestRemoveMember}
                onPromote={handlePromoteMember}
                onStepDown={handleRequestStepDown}
              />
            </div>

            <div className="flex flex-col gap-2">
              <label
                htmlFor="manage-household-invite-email"
                className="text-xs font-semibold uppercase tracking-wide text-ink-tertiary"
              >
                {t('settings.inviteByEmail')}
              </label>
              <div className="flex gap-2">
                <input
                  id="manage-household-invite-email"
                  type="email"
                  placeholder={t('settings.inviteEmailPlaceholder')}
                  value={inviteEmail}
                  aria-invalid={inviteError ? true : undefined}
                  aria-describedby={
                    inviteError ? 'manage-household-invite-error' : undefined
                  }
                  onChange={(e) => setInviteEmail(e.target.value)}
                  className={`flex-1 px-3 py-1.5 text-input md:text-sm rounded-lg border ${inviteError ? 'border-danger' : 'border-input-border'} ${FIELD_FOCUS_RING}`}
                />
                <Button
                  size="sm"
                  variant="secondary"
                  isPending={inviting}
                  onPress={handleInvite}
                >
                  {t('common.invite')}
                </Button>
              </div>
              {inviteError && (
                <p
                  id="manage-household-invite-error"
                  role="alert"
                  className="text-sm text-danger-ink"
                >
                  {inviteError}
                </p>
              )}
            </div>

            {error && (
              <p role="alert" className="text-sm text-danger-ink">
                {error}
              </p>
            )}

            <div className="border-t border-line pt-3">
              <Button size="sm" variant="danger-soft" onPress={handleLeaveOpen}>
                {t('settings.leaveHousehold')}
              </Button>
            </div>
          </ModalBody>
          <ModalFooter>
            <Button variant="tertiary" onPress={onClose} isDisabled={busy}>
              {t('common.close')}
            </Button>
          </ModalFooter>
        </ModalDialog>
      </ModalContainer>
      <LeaveHouseholdModal
        household={confirmLeave ? household : null}
        onClose={handleLeaveClose}
        onLeft={handleLeft}
      />
      <ConfirmDialog
        isOpen={confirmRotate}
        title={t('settingsPage.household.rotateTitle')}
        body={t('settingsPage.household.rotateBody')}
        confirmLabel={t('settingsPage.household.newCode')}
        busy={rotating}
        onConfirm={handleRotateCode}
        onClose={handleRotateClose}
      />
      <ConfirmDialog
        isOpen={confirmStepDown}
        title={t('settingsPage.household.stepDownTitle')}
        body={t('settingsPage.household.stepDownBody')}
        confirmLabel={t('settings.stepDownAdmin')}
        busy={busyUserId !== null}
        onConfirm={handleConfirmStepDown}
        onClose={handleStepDownClose}
      />
      <ConfirmDialog
        isOpen={memberToRemove !== null}
        title={t('settingsPage.household.removeMemberTitle', {
          name: removeName,
        })}
        body={t('settingsPage.household.removeMemberBody')}
        confirmLabel={t('common.remove')}
        busy={busyUserId !== null}
        onConfirm={handleConfirmRemoveMember}
        onClose={handleRemoveClose}
      />
    </Modal>
  )
}

export default ManageHouseholdModal
