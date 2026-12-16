import ImportDuplicateModal from '../../../pages/RecipesPage/ImportDuplicateModal'
import ImportManualActionModal from '../../../pages/RecipesPage/ImportManualActionModal'
import { isDuplicateImportFailure } from '../../../pages/RecipesPage/helpers'
import type { ImportJobActions } from './useImportJobActions'

interface ImportAttentionModalsProps {
  actions: ImportJobActions
}

/** The manual-action and duplicate dialogs for the import job that needs the user. */
const ImportAttentionModals = ({ actions }: ImportAttentionModalsProps) => {
  const { attentionJob } = actions

  return (
    <>
      <ImportManualActionModal
        isOpen={
          attentionJob !== null && !isDuplicateImportFailure(attentionJob)
        }
        onClose={actions.closeAttentionModal}
        onRemove={actions.handleRemoveJob}
        onContinue={actions.handleManualContinue}
      />
      <ImportDuplicateModal
        isOpen={attentionJob !== null && isDuplicateImportFailure(attentionJob)}
        canGoToRecipe={Boolean(attentionJob?.duplicate_recipe_id)}
        onClose={actions.closeAttentionModal}
        onDontImport={actions.handleRemoveJob}
        onGoToRecipe={actions.handleGoToRecipe}
        onImportAnyway={actions.handleImportAnyway}
      />
    </>
  )
}

export default ImportAttentionModals
