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
import { disconnectGoogle } from '../../../api/client'
import Modal from '../../../components/AnimatedModal'
import ModalTitle from '../../../components/ModalTitle'
import { useAuth } from '../../../context/useAuth'
import { accountErrorMessage } from './accountErrors'

interface DisconnectGoogleModalProps {
  isOpen: boolean
  onClose: () => void
}

const DisconnectGoogleModal = ({
  isOpen,
  onClose,
}: DisconnectGoogleModalProps) => {
  const { t } = useTranslation()
  const { refreshUser } = useAuth()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const busyRef = useRef(false)

  const [prevOpen, setPrevOpen] = useState(isOpen)
  if (isOpen !== prevOpen) {
    setPrevOpen(isOpen)
    if (isOpen) setError(null)
  }

  const handleConfirm = useCallback(async () => {
    if (busyRef.current) return

    busyRef.current = true
    setBusy(true)
    setError(null)
    try {
      await disconnectGoogle()
      await refreshUser()
      toast.success(t('settingsPage.account.googleDisconnected'), {
        timeout: 3000,
      })
      onClose()
    } catch (e) {
      setError(accountErrorMessage(e, t))
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }, [refreshUser, onClose, t])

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
            <ModalTitle>
              {t('settingsPage.account.disconnectGoogleTitle')}
            </ModalTitle>
          </ModalHeader>
          <ModalBody className="flex flex-col gap-3">
            <p className="text-sm text-ink-secondary">
              {t('settingsPage.account.disconnectGoogleBody')}
            </p>
            {error && (
              <p className="text-sm text-danger-ink" role="alert">
                {error}
              </p>
            )}
          </ModalBody>
          <ModalFooter>
            <Button variant="tertiary" onPress={onClose}>
              {t('common.cancel')}
            </Button>
            <Button variant="danger" onPress={handleConfirm} isPending={busy}>
              {t('settingsPage.account.disconnect')}
            </Button>
          </ModalFooter>
        </ModalDialog>
      </ModalContainer>
    </Modal>
  )
}

export default DisconnectGoogleModal
