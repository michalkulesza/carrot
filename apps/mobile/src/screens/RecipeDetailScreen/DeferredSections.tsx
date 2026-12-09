import { memo } from 'react'
import { View } from 'react-native'
import type { RecipeOut } from '@carrot/shared/types'
import DeleteRecipeButton from './DeleteRecipeButton'
import DimmedWhileEditing from './DimmedWhileEditing'
import EditStepsSection from './EditStepsSection'
import FadeSection from './FadeSection'
import type { EditDraft } from './helpers'
import NotesSection from './NotesSection'
import RelatedRecipesSection from './RelatedRecipesSection'
import { ScrollIntoViewContext, type ScrollIntoViewActions } from './ScrollIntoViewContext'
import SourceNotesSection from './SourceNotesSection'
import StepsSection from './StepsSection'
import { styles } from './styles'
import type { AnchorRef } from './useScrollAnchor'
import type { StepFocusTarget } from './useScrollToStep'

interface DeferredSectionsProps {
  recipe: RecipeOut
  unitMode: string
  fontSizeIndex: number
  scrollIntoViewActions: ScrollIntoViewActions
  focusTarget: StepFocusTarget | null
  onFocusRow: (row: View | null) => void
  registerAnchor: (key: string) => AnchorRef
  editing: boolean
  draft: EditDraft | null
  saving: boolean
  onOpenStep: (ci: number, si: number) => void
  onAddStep: (ci: number) => void
  onDeleteRecipe: () => void
  canDeleteRecipe: boolean
}

// The sections below the ingredients; each swaps between its read and edit form in place.
const DeferredSections = ({
  recipe,
  unitMode,
  fontSizeIndex,
  scrollIntoViewActions,
  focusTarget,
  onFocusRow,
  registerAnchor,
  editing,
  draft,
  saving,
  onOpenStep,
  onAddStep,
  onDeleteRecipe,
  canDeleteRecipe,
}: DeferredSectionsProps) => {
  const sourceNotes = recipe.source_notes?.trim()
  const editDraft = editing ? draft : null

  return (
    <>
      <FadeSection>
        <View ref={registerAnchor('steps')} collapsable={false}>
          {editDraft ? (
            <EditStepsSection
              components={editDraft.components}
              fontSizeIndex={fontSizeIndex}
              onOpenStep={onOpenStep}
              onAddStep={onAddStep}
              registerAnchor={registerAnchor}
            />
          ) : (
            <StepsSection
              recipe={recipe}
              unitMode={unitMode}
              fontSizeIndex={fontSizeIndex}
              focusTarget={focusTarget}
              onFocusRow={onFocusRow}
              registerAnchor={registerAnchor}
            />
          )}
        </View>
      </FadeSection>
      {sourceNotes ? (
        <FadeSection>
          <View ref={registerAnchor('source-notes')} collapsable={false}>
            <DimmedWhileEditing active={editing}>
              <SourceNotesSection notes={sourceNotes} />
            </DimmedWhileEditing>
          </View>
        </FadeSection>
      ) : null}
      <FadeSection>
        <View ref={registerAnchor('notes')} collapsable={false}>
          <ScrollIntoViewContext.Provider value={scrollIntoViewActions}>
            <NotesSection recipe={recipe} />
          </ScrollIntoViewContext.Provider>
        </View>
      </FadeSection>
      <FadeSection>
        <View ref={registerAnchor('related')} collapsable={false}>
          <RelatedRecipesSection recipeId={recipe.id} editing={editing} />
        </View>
      </FadeSection>
      {editing || canDeleteRecipe ? (
        <View style={styles.editFooter}>
          <DeleteRecipeButton disabled={saving} onPress={onDeleteRecipe} />
        </View>
      ) : null}
    </>
  )
}

export default memo(DeferredSections)
