import type { ReactNode } from 'react'
import { ModalBody, ModalContainer, ModalDialog } from '@heroui/react'
import Modal from '../../AnimatedModal'

interface RecipeModalFrameProps {
  /** Names the dialog while its content has no heading yet (loading). */
  label?: string
  onOpenChange: (open: boolean) => void
  children: ReactNode
}

/** The recipe dialog chrome, shared by the loaded modal and its loading skeleton so the swap keeps one backdrop. */
const RecipeModalFrame = ({
  label,
  onOpenChange,
  children,
}: RecipeModalFrameProps) => (
  <Modal isOpen onOpenChange={onOpenChange}>
    <ModalContainer
      size="lg"
      scroll="inside"
      className="!rounded-none lg:!rounded-card overflow-hidden"
    >
      <ModalDialog
        aria-label={label}
        className="!p-0 !w-screen !max-w-none !h-dvh !max-h-none !rounded-none lg:!w-[min(1120px,calc(100vw-3rem))] lg:!max-w-280 lg:!h-[min(820px,calc(100dvh-2rem))] lg:!rounded-card"
      >
        <ModalBody className="!p-0 !overflow-hidden min-h-0 flex-1">
          {children}
        </ModalBody>
      </ModalDialog>
    </ModalContainer>
  </Modal>
)

export default RecipeModalFrame
