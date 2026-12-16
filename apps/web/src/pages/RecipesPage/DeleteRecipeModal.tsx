import { useState } from 'react'
import {
  ModalContainer,
  ModalDialog,
  ModalHeader,
  ModalBody,
  ModalFooter,
  Button,
} from '@heroui/react'
import { useTranslation } from 'react-i18next'
import Modal from '../../components/AnimatedModal'
import ModalTitle from '../../components/ModalTitle'
import type { DeleteRequest } from './RecipeActions/useDeleteRecipes'

interface DeleteRecipeModalProps {
  request: DeleteRequest | null
  deleting: boolean
  onCancel: () => void
  onConfirm: () => void
}

const DeleteRecipeModal = ({
  request,
  deleting,
  onCancel,
  onConfirm,
}: DeleteRecipeModalProps) => {
  const { t } = useTranslation()
  // Keep the last request so the text doesn't change while the dialog fades out.
  const [current, setCurrent] = useState<DeleteRequest | null>(request)
  if (request && request !== current) setCurrent(request)

  const handleOpenChange = (open: boolean) => {
    if (!open) onCancel()
  }

  return (
    <Modal isOpen={!!request} onOpenChange={handleOpenChange}>
      <ModalContainer size="sm" className="!rounded-xl">
        <ModalDialog>
          <ModalHeader className="text-base font-semibold">
            <ModalTitle>
              {current?.kind === 'bulk'
                ? t('recipes.bulkDeleteConfirm', {
                    count: current.recipes.length,
                  })
                : t('recipes.deleteTitle')}
            </ModalTitle>
          </ModalHeader>
          <ModalBody>
            <p className="text-sm text-ink-secondary">
              {current?.kind === 'bulk'
                ? t('recipes.bulkDeleteBody', { count: current.recipes.length })
                : t('recipes.deleteConfirm', { title: current?.recipe.title })}
            </p>
          </ModalBody>
          <ModalFooter className="flex justify-end gap-2">
            <Button variant="tertiary" onPress={onCancel} isDisabled={deleting}>
              {t('common.cancel')}
            </Button>
            <Button variant="danger" onPress={onConfirm} isDisabled={deleting}>
              {deleting ? t('common.deleting') : t('common.delete')}
            </Button>
          </ModalFooter>
        </ModalDialog>
      </ModalContainer>
    </Modal>
  )
}

export default DeleteRecipeModal
