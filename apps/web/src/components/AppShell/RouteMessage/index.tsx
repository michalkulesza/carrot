import { ModalContainer, ModalDialog } from '@heroui/react'
import { useTranslation } from 'react-i18next'
import Modal from '../../AnimatedModal'
import { FOCUS_RING } from '../../../utils/focusRing'

const RouteMessage = ({
  title,
  onClose,
  retry,
}: {
  title: string
  onClose?: () => void
  retry?: () => void
}) => {
  const { t } = useTranslation()

  return (
    <Modal
      isOpen
      onOpenChange={(open) => {
        if (!open) onClose?.()
      }}
    >
      <ModalContainer size="sm">
        <ModalDialog
          aria-label={t(title)}
          className="w-full max-w-sm rounded-xl bg-surface-raised p-6 text-center shadow-xl"
        >
          <h2 role="alert" className="text-subtitle font-semibold">
            {t(title)}
          </h2>
          <div className="mt-5 flex justify-center gap-3">
            {retry && (
              <button
                className={`cursor-pointer rounded-lg bg-action px-4 py-2 text-action-foreground transition-colors hover:opacity-90 motion-reduce:transition-none ${FOCUS_RING}`}
                onClick={retry}
              >
                {t('common.tryAgain')}
              </button>
            )}
            {onClose && (
              <button
                className={`cursor-pointer rounded-lg border px-4 py-2 transition-colors hover:bg-control-hover motion-reduce:transition-none ${FOCUS_RING}`}
                onClick={onClose}
              >
                {t('common.close')}
              </button>
            )}
          </div>
        </ModalDialog>
      </ModalContainer>
    </Modal>
  )
}

export default RouteMessage
