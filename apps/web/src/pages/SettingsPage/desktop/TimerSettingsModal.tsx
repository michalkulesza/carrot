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
import Modal from '../../../components/AnimatedModal'
import ModalTitle from '../../../components/ModalTitle'
import TimerSettingsSection from '../TimerSettingsSection'

interface TimerSettingsModalProps {
  isOpen: boolean
  onClose: () => void
}

/** The existing timer list and keep-screen-on toggle, opened from the Preferences card. */
const TimerSettingsModal = ({ isOpen, onClose }: TimerSettingsModalProps) => {
  const { t } = useTranslation()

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
            <ModalTitle>{t('settings.timers')}</ModalTitle>
          </ModalHeader>
          <ModalBody>
            <TimerSettingsSection />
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

export default TimerSettingsModal
