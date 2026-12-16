import { ModalContainer, ModalDialog } from '@heroui/react'
import { useTranslation } from 'react-i18next'
import Modal from '../../AnimatedModal'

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
          aria-live="polite"
          className="w-full max-w-sm rounded-xl bg-surface-raised p-6 text-center shadow-xl"
        >
          <h2 className="text-subtitle font-semibold">{t(title)}</h2>
          <div className="mt-5 flex justify-center gap-3">
            {retry && (
              <button
                className="rounded-lg bg-action px-4 py-2 text-action-foreground"
                onClick={retry}
              >
                {t('common.tryAgain')}
              </button>
            )}
            {onClose && (
              <button className="rounded-lg border px-4 py-2" onClick={onClose}>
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
