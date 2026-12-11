import { useHousehold } from '../../../context/HouseholdContext'
import AssignToMealPlanModal from '../../../components/AssignToMealPlanModal'
import AddToListPopover from '../../../components/AddToListPopover'
import DeleteRecipeModal from '../DeleteRecipeModal'
import DuplicateRecipeDialog from '../DuplicateRecipeDialog'
import MoveHouseholdConfirmModal from '../MoveHouseholdConfirmModal'
import type { RecipeActions } from './useRecipeActions'

interface RecipeActionModalsProps {
  actions: RecipeActions
}

// The dialogs behind the row menu and bulk bar; render once per page.
const RecipeActionModals = ({ actions }: RecipeActionModalsProps) => {
  const { activeHousehold } = useHousehold()
  const {
    plan,
    closePlan,
    onPlanned,
    onPlanFailed,
    transfer,
    deletion,
    duplicateRequest,
    closeDuplicate,
    addToListRequest,
    closeAddToList,
  } = actions.modals

  return (
    <>
      <AssignToMealPlanModal
        isOpen={plan.open}
        onClose={closePlan}
        recipeIds={plan.recipeIds}
        onAssigned={onPlanned}
        onFailed={onPlanFailed}
      />
      <MoveHouseholdConfirmModal
        isOpen={transfer.confirmOpen}
        recipes={transfer.state.recipes}
        source={activeHousehold}
        target={transfer.state.target}
        moving={transfer.busy}
        onConfirm={transfer.confirmMove}
        onCancel={transfer.closeConfirm}
      />
      {duplicateRequest && (
        <DuplicateRecipeDialog
          key={`${duplicateRequest.recipe.id}-${duplicateRequest.anchor.top}`}
          request={duplicateRequest}
          onClose={closeDuplicate}
        />
      )}
      {addToListRequest && (
        <AddToListPopover
          key={addToListRequest.recipe.id}
          recipeId={addToListRequest.recipe.id}
          initialRecipe={addToListRequest.recipe}
          anchor={addToListRequest.anchor}
          placement="overlay"
          onClose={closeAddToList}
        />
      )}
      <DeleteRecipeModal
        request={deletion.request}
        deleting={deletion.deleting}
        onCancel={deletion.cancel}
        onConfirm={deletion.confirm}
      />
    </>
  )
}

export default RecipeActionModals
