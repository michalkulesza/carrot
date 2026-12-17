import {
  ModalContainer,
  ModalDialog,
  ModalHeader,
  ModalBody,
  ModalFooter,
  Button,
} from '@heroui/react'
import { useTranslation } from 'react-i18next'
import { useRecipePlannedDays } from '@carrot/shared/hooks/useRecipePlannedDays'
import type { HouseholdOut, RecipeOut } from '@carrot/shared/types'
import Modal from '../../../components/AnimatedModal'
import ModalTitle from '../../../components/ModalTitle'
import { countRecipesWithPlannedDays } from '../RecipeActions/helpers'
import { useLookupGrace } from './useLookupGrace'

interface MoveHouseholdConfirmModalProps {
  isOpen: boolean
  recipes: RecipeOut[]
  /** The household the recipes are moved out of (the one being browsed). */
  source: HouseholdOut | null
  target: HouseholdOut | null
  moving: boolean
  onConfirm: () => void
  onCancel: () => void
}

const MoveHouseholdConfirmModal = ({
  isOpen,
  recipes,
  source,
  target,
  moving,
  onConfirm,
  onCancel,
}: MoveHouseholdConfirmModalProps) => {
  const { t } = useTranslation()
  const recipeIds = isOpen ? recipes.map((r) => r.id) : []
  const { plannedDays, isPending, error } = useRecipePlannedDays(
    recipeIds,
    source?.id ?? null
  )
  // The planned-days line is a nicety: a failed or slow lookup must never block moving.
  const graceElapsed = useLookupGrace(isOpen, isPending)
  const lookupBlocking = isOpen && isPending && !error && !graceElapsed
  const isBulk = recipes.length > 1
  const plannedRecipeCount = countRecipesWithPlannedDays(recipeIds, plannedDays)
  const singlePlannedDays = isBulk ? 0 : (plannedDays[recipeIds[0] ?? ''] ?? 0)
  const sourceName = source?.name ?? ''

  const handleOpenChange = (open: boolean) => {
    if (!open) onCancel()
  }

  return (
    <Modal isOpen={isOpen} onOpenChange={handleOpenChange}>
      <ModalContainer size="sm" className="!rounded-xl">
        <ModalDialog>
          <ModalHeader className="text-body font-semibold">
            <ModalTitle>
              {t('recipes.moveConfirmTitle', {
                count: recipes.length,
                household: target?.name ?? '',
              })}
            </ModalTitle>
          </ModalHeader>
          <ModalBody className="gap-2">
            <p className="text-sm text-ink-secondary">
              {t(
                isBulk
                  ? 'recipes.moveConfirmBodyBulk'
                  : 'recipes.moveConfirmBody',
                { household: sourceName }
              )}
            </p>
            {singlePlannedDays > 0 && (
              <p className="text-sm text-ink-secondary">
                {t('recipes.movePlannedDays', { count: singlePlannedDays })}
              </p>
            )}
            {isBulk && plannedRecipeCount > 0 && (
              <p className="text-sm text-ink-secondary">
                {t('recipes.moveBulkPlannedRecipes', {
                  count: plannedRecipeCount,
                })}
              </p>
            )}
          </ModalBody>
          <ModalFooter className="flex justify-end gap-2">
            <Button variant="tertiary" onPress={onCancel} isDisabled={moving}>
              {t('common.cancel')}
            </Button>
            <Button
              variant="primary"
              onPress={onConfirm}
              isDisabled={moving || lookupBlocking}
            >
              {t('recipes.moveConfirmAction')}
            </Button>
          </ModalFooter>
        </ModalDialog>
      </ModalContainer>
    </Modal>
  )
}

export default MoveHouseholdConfirmModal
