import type { RecipeOut } from '@carrot/shared/types'
import InsightsPanel from './Insights'
import PickerPanel from './Picker'

export type SidePanelMode =
  | { kind: 'insights' }
  | {
      kind: 'picker'
      date: string /* YYYY-MM-DD */
      replaceEntryId?: string
    }

export interface MealPlanSidePanelProps {
  mode: SidePanelMode
  recipes: RecipeOut[]
  recipesLoading: boolean
  householdName: string
  addedRecipeIds: ReadonlySet<string>
  onAddRecipe: (recipe: RecipeOut) => void
  onAddText: (text: string) => void
  onClose: () => void
  onSelectDay: (date: string) => void
}

export function MealPlanSidePanel({
  mode,
  recipes,
  recipesLoading,
  householdName,
  addedRecipeIds,
  onAddRecipe,
  onAddText,
  onClose,
  onSelectDay,
}: MealPlanSidePanelProps) {
  return (
    <div className="h-full overflow-y-auto overscroll-contain p-5">
      {mode.kind === 'insights' ? (
        <InsightsPanel
          householdName={householdName}
          onSelectDay={onSelectDay}
        />
      ) : (
        <PickerPanel
          date={mode.date}
          recipes={recipes}
          recipesLoading={recipesLoading}
          addedRecipeIds={addedRecipeIds}
          onAddRecipe={onAddRecipe}
          onAddText={onAddText}
          onClose={onClose}
        />
      )}
    </div>
  )
}
