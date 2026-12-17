import { useCallback, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Button,
  ModalBody,
  ModalContainer,
  ModalDialog,
  ModalFooter,
  ModalHeader,
} from '@heroui/react'
import Modal from '../AnimatedModal'
import ModalTitle from '../ModalTitle'

interface ConfirmDialogProps {
  isOpen: boolean
  title: string
  body?: ReactNode
  confirmLabel: string
  /** Shown under the body, e.g. when the confirmed action failed. */
  error?: string | null
  /** While true the dialog cannot be dismissed and the confirm button shows a spinner. */
  busy?: boolean
  onConfirm: () => void
  onClose: () => void
}

/** Small destructive-action confirmation. The caller owns the in-flight guard and passes `busy`. */
const ConfirmDialog = ({
  isOpen,
  title,
  body,
  confirmLabel,
  error,
  busy = false,
  onConfirm,
  onClose,
}: ConfirmDialogProps) => {
  const { t } = useTranslation()

  const handleOpenChange = useCallback(
    (open: boolean) => {
      if (!open && !busy) onClose()
    },
    [busy, onClose]
  )

  return (
    <Modal isOpen={isOpen} onOpenChange={handleOpenChange}>
      <ModalContainer size="sm" className="!rounded-xl overflow-hidden">
        <ModalDialog>
          <ModalHeader>
            <ModalTitle>{title}</ModalTitle>
          </ModalHeader>
          <ModalBody className="flex flex-col gap-2">
            {body && <p className="text-sm text-ink-secondary">{body}</p>}
            {error && (
              <p role="alert" className="text-sm text-danger-ink">
                {error}
              </p>
            )}
          </ModalBody>
          <ModalFooter>
            <Button variant="tertiary" onPress={onClose} isDisabled={busy}>
              {t('common.cancel')}
            </Button>
            <Button variant="danger" onPress={onConfirm} isPending={busy}>
              {confirmLabel}
            </Button>
          </ModalFooter>
        </ModalDialog>
      </ModalContainer>
    </Modal>
  )
}

export default ConfirmDialog
