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
import ModalTitle from '../../components/ModalTitle'
import { FIELD_FOCUS_RING } from '../../utils/focusRing'
import ColorSwatchPicker from './ColorSwatchPicker'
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
  } = useManageHousehold({ household, isOpen, onClose, onChanged })
  const handleOpenChange = useCallback(
    (open: boolean) => {
      if (!open) onClose()
    },
    [onClose]
  )

  return (
    <Modal isOpen={isOpen} onOpenChange={handleOpenChange}>
      <ModalContainer size="sm" className="!rounded-xl overflow-hidden">
        <ModalDialog>
          <ModalHeader>
            <ModalTitle>{t('settings.manageHousehold')}</ModalTitle>
          </ModalHeader>
          <ModalBody className="flex flex-col gap-5">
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
                    onPress={handleRotateCode}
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
                onRemove={handleRemoveMember}
                onPromote={handlePromoteMember}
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
              {!confirmLeave ? (
                <Button
                  ref={leaveButtonRef}
                  size="sm"
                  variant="danger-soft"
                  onPress={() => setConfirmLeave(true)}
                >
                  {t('settings.leaveHousehold')}
                </Button>
              ) : (
                <div className="flex items-center gap-2">
                  <span className="text-sm text-danger-ink font-medium">
                    {t('settings.areYouSure')}
                  </span>
                  <Button
                    size="sm"
                    variant="danger"
                    isPending={leaving}
                    onPress={handleLeave}
                  >
                    {t('settings.leaveHousehold')}
                  </Button>
                  <Button
                    ref={cancelLeaveRef}
                    size="sm"
                    variant="tertiary"
                    onPress={() => setConfirmLeave(false)}
                  >
                    {t('common.cancel')}
                  </Button>
                </div>
              )}
            </div>
          </ModalBody>
          <ModalFooter>
            <Button variant="tertiary" onPress={onClose}>
              {t('common.close')}
            </Button>
          </ModalFooter>
        </ModalDialog>
      </ModalContainer>
    </Modal>
  )
}

export default ManageHouseholdModal
