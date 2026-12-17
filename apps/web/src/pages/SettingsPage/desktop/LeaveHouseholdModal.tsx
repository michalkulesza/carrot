import { useCallback, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Button,
  ModalBody,
  ModalContainer,
  ModalDialog,
  ModalFooter,
  ModalHeader,
  toast,
} from '@heroui/react'
import type { HouseholdOut } from '@carrot/shared/types'
import { leaveHousehold } from '../../../api/client'
import Modal from '../../../components/AnimatedModal'
import ModalTitle from '../../../components/ModalTitle'
import { useAuth } from '../../../context/useAuth'
import { useHousehold } from '../../../context/useHousehold'

interface LeaveHouseholdModalProps {
  household: HouseholdOut | null
  onClose: () => void
  onLeft?: () => void
}

const LeaveHouseholdModal = ({
  household,
  onClose,
  onLeft,
}: LeaveHouseholdModalProps) => {
  const { t } = useTranslation()
  const { refreshUser } = useAuth()
  const { refetchHouseholds } = useHousehold()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const busyRef = useRef(false)

  const [prevHousehold, setPrevHousehold] = useState(household)
  if (household !== prevHousehold) {
    setPrevHousehold(household)
    if (household) setError(null)
  }

  const handleConfirm = useCallback(async () => {
    if (!household || busyRef.current) return

    busyRef.current = true
    setBusy(true)
    setError(null)
    try {
      await leaveHousehold(household.id)
      // The server moves the active household when the user leaves it.
      await refreshUser()
      refetchHouseholds()
      toast(t('settings.leftHousehold'), { timeout: 3000 })
      onClose()
      onLeft?.()
    } catch (e) {
      setError(e instanceof Error ? e.message : t('settings.leaveFailed'))
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }, [household, refreshUser, refetchHouseholds, onClose, onLeft, t])

  const handleOpenChange = useCallback(
    (open: boolean) => {
      if (!open) onClose()
    },
    [onClose]
  )

  return (
    <Modal isOpen={household !== null} onOpenChange={handleOpenChange}>
      <ModalContainer size="sm" className="!rounded-xl overflow-hidden">
        <ModalDialog>
          <ModalHeader>
            <ModalTitle>
              {t('settingsPage.household.leaveTitle', {
                name: household?.name,
              })}
            </ModalTitle>
          </ModalHeader>
          <ModalBody className="flex flex-col gap-2">
            <p className="text-sm text-ink-secondary">
              {t('settingsPage.household.leaveBody')}
            </p>
            {error && (
              <p role="alert" className="text-sm text-danger-ink">
                {error}
              </p>
            )}
          </ModalBody>
          <ModalFooter>
            <Button variant="tertiary" onPress={onClose}>
              {t('common.cancel')}
            </Button>
            <Button variant="danger" onPress={handleConfirm} isPending={busy}>
              {t('settings.leaveHousehold')}
            </Button>
          </ModalFooter>
        </ModalDialog>
      </ModalContainer>
    </Modal>
  )
}

export default LeaveHouseholdModal
