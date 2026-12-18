import type { ReactNode } from 'react'
import { ModalBody, ModalContainer, ModalDialog } from '@heroui/react'
import Modal from '../../AnimatedModal'

interface PublicRecipeModalFrameProps {
  /** Names the dialog while its content has no title yet (loading). */
  label?: string
  onOpenChange: (open: boolean) => void
  children: ReactNode
}

/** The dialog a signed-in viewer sees a shared recipe in, shared by the loaded page and its skeleton. */
const PublicRecipeModalFrame = ({
  label,
  onOpenChange,
  children,
}: PublicRecipeModalFrameProps) => (
  <Modal isOpen onOpenChange={onOpenChange}>
    <ModalContainer
      size="lg"
      scroll="inside"
      className="!rounded-xl overflow-hidden"
    >
      <ModalDialog
        aria-label={label}
        className="!max-w-178 !p-0 max-h-[calc(100dvh-2rem)] sm:max-h-250 rounded-xl"
      >
        <ModalBody className="!p-0">{children}</ModalBody>
      </ModalDialog>
    </ModalContainer>
  </Modal>
)

export default PublicRecipeModalFrame
