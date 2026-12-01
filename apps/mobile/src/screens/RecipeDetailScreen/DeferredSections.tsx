import { memo } from 'react'
import type { View } from 'react-native'
import type { RecipeOut } from '@carrot/shared/types'
import FadeSection from './FadeSection'
import NotesSection from './NotesSection'
import RelatedRecipesSection from './RelatedRecipesSection'
import { ScrollIntoViewContext, type ScrollIntoViewActions } from './ScrollIntoViewContext'
import SourceNotesSection from './SourceNotesSection'
import StepsSection from './StepsSection'
import type { StepFocusTarget } from './useScrollToStep'

interface DeferredSectionsProps {
  recipe: RecipeOut
  unitSystem: string
  fontSizeIndex: number
  scrollIntoViewActions: ScrollIntoViewActions
  focusTarget: StepFocusTarget | null
  onFocusRow: (row: View | null) => void
}

const DeferredSections = ({
  recipe,
  unitSystem,
  fontSizeIndex,
  scrollIntoViewActions,
  focusTarget,
  onFocusRow,
}: DeferredSectionsProps) => {
  const sourceNotes = recipe.source_notes?.trim()

  return (
    <>
      <FadeSection>
        <StepsSection
          recipe={recipe}
          unitSystem={unitSystem}
          fontSizeIndex={fontSizeIndex}
          focusTarget={focusTarget}
          onFocusRow={onFocusRow}
        />
      </FadeSection>
      {sourceNotes ? (
        <FadeSection>
          <SourceNotesSection notes={sourceNotes} />
        </FadeSection>
      ) : null}
      <FadeSection>
        <ScrollIntoViewContext.Provider value={scrollIntoViewActions}>
          <NotesSection recipe={recipe} />
        </ScrollIntoViewContext.Provider>
      </FadeSection>
      <FadeSection>
        <RelatedRecipesSection recipeId={recipe.id} />
      </FadeSection>
    </>
  )
}

export default memo(DeferredSections)
