import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native'
import { useShowOriginalUnits } from '../../lib/originalUnitsOverride'
import HiddenTopEdgeEffect from '../../components/HiddenTopEdgeEffect'
import type { EdgeInsets } from 'react-native-safe-area-context'
import { usePreferences } from '@carrot/shared/hooks/usePreferences'
import type { RecipeOut } from '@carrot/shared/types'
import { resolveUnitMode } from '@carrot/shared/utils/unitConversions'
import DeleteRecipeButton from './DeleteRecipeButton'
import EditHero from './EditHero'
import EditIngredientsSection from './EditIngredientsSection'
import EditStatsGrid from './EditStatsGrid'
import EditStepsSection from './EditStepsSection'
import EditTitleBlock from './EditTitleBlock'
import type { EditDraft } from './helpers'
import IngredientEditSheet from './IngredientEditSheet'
import LocalRelatedRecipesSection from './LocalRelatedRecipesSection'
import NotesEditor from './NotesEditor'
import NotesSection from './NotesSection'
import RelatedRecipesSection from './RelatedRecipesSection'
import ServesCookRow from './ServesCookRow'
import StepEditSheet from './StepEditSheet'
import TaxonomySection from './TaxonomySection'
import { styles } from './styles'
import type { useEditDraft } from './useEditDraft'
import { ScrollIntoViewContext } from './ScrollIntoViewContext'
import { useFontSizeIndex } from './useDisplayPrefs'
import { useEditSections } from './useEditSections'
import { KEYBOARD_SCROLL_EVENT_THROTTLE, useKeyboardScroll } from './useKeyboardScroll'

type EditDraftState = ReturnType<typeof useEditDraft>

export type EditViewSource =
  | { mode: 'edit'; recipe: RecipeOut; onDeleteRecipe: () => void }
  | {
      mode: 'new'
      notes: string | null
      onNotesChange: (notes: string) => Promise<void>
      onNotesInput: (notes: string) => void
      related: RecipeOut[]
      onRelatedChange: (related: RecipeOut[]) => void
    }

type EditViewProps = {
  source: EditViewSource
  draft: EditDraft
  saving: boolean
  insets: EdgeInsets
} & Pick<
  EditDraftState,
  | 'handlePickThumbnail'
  | 'handleNutritionChange'
  | 'handleServingsChange'
  | 'updateComp'
  | 'setIngredient'
  | 'setStatedEquivalent'
  | 'addIngredient'
  | 'setIngredientCategory'
  | 'removeIngredient'
  | 'setStep'
  | 'addStep'
  | 'removeStep'
  | 'setDraft'
  | 'setThumbErrored'
  | 'uploadingThumb'
  | 'thumbErrored'
>

const KEYBOARD_BEHAVIOR = Platform.OS === 'ios' ? 'padding' : 'height'

const EditView = ({
  source,
  draft,
  saving,
  insets,
  handlePickThumbnail,
  handleNutritionChange,
  handleServingsChange,
  updateComp,
  setIngredient,
  setStatedEquivalent,
  setIngredientCategory,
  addIngredient,
  removeIngredient,
  setStep,
  addStep,
  removeStep,
  setDraft,
  setThumbErrored,
  uploadingThumb,
  thumbErrored,
}: EditViewProps) => {
  const { preferences } = usePreferences()
  const showOriginalUnits = useShowOriginalUnits(source.mode === 'edit' ? source.recipe.id : '')
  const sections = useEditSections({
    draft,
    active: true,
    checkingRecipe: source.mode === 'edit' ? source.recipe : null,
    storedRecipe: source.mode === 'edit' ? source.recipe : null,
    unitMode: resolveUnitMode(preferences?.unit_system ?? 'metric', showOriginalUnits),
    handleServingsChange,
    updateComp,
    setIngredient,
    setStatedEquivalent,
    setIngredientCategory,
    addIngredient,
    removeIngredient,
    setStep,
    addStep,
    removeStep,
    setDraft,
  })

  const fontSizeIndex = useFontSizeIndex()
  const keyboardScroll = useKeyboardScroll()
  const scrollContentStyle = { paddingBottom: 40 + insets.bottom }

  return (
    <KeyboardAvoidingView style={styles.container} behavior={KEYBOARD_BEHAVIOR}>
      <HiddenTopEdgeEffect>
        <ScrollView
          ref={keyboardScroll.scrollRef}
          style={styles.scroll}
          contentContainerStyle={scrollContentStyle}
          contentInsetAdjustmentBehavior="never"
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          onScroll={keyboardScroll.handleScroll}
          onTouchStart={keyboardScroll.handleTouchStart}
          scrollEventThrottle={KEYBOARD_SCROLL_EVENT_THROTTLE}
        >
          <EditHero
            title={draft.title}
            thumbnailUrl={draft.thumbnail_url}
            topInset={insets.top}
            errored={thumbErrored}
            uploading={uploadingThumb}
            onError={setThumbErrored}
            onPickThumbnail={handlePickThumbnail}
          />

          <View style={styles.titleBlock}>
            <EditTitleBlock
              recipe={source.mode === 'edit' ? source.recipe : undefined}
              title={draft.title}
              onTitleChange={sections.handleTitleChange}
              onDeleteRecipe={source.mode === 'edit' ? source.onDeleteRecipe : undefined}
            />
            <TaxonomySection taxonomy={draft.taxonomy} onChange={sections.handleTaxonomyChange} />
            <EditStatsGrid values={sections.nutritionValues} onChange={handleNutritionChange} />
            <ServesCookRow
              servings={sections.servings}
              onDecreaseServings={sections.handleDecreaseServings}
              onIncreaseServings={sections.handleIncreaseServings}
            />
          </View>

          <EditIngredientsSection
            components={draft.components}
            checkingLines={sections.checkingLines}
            showOriginalUnitsCaption={sections.showOriginalUnitsCaption}
            fontSizeIndex={fontSizeIndex}
            onNameChange={sections.handleGroupNameChange}
            onOpenIngredient={sections.ingredientSheet.open}
            onAddIngredient={sections.ingredientSheet.addAndOpen}
          />
          <EditStepsSection
            components={draft.components}
            fontSizeIndex={fontSizeIndex}
            onOpenStep={sections.stepSheet.open}
            onAddStep={sections.stepSheet.addAndOpen}
          />
          <ScrollIntoViewContext.Provider value={keyboardScroll.actions}>
            {source.mode === 'edit' ? (
              <NotesSection recipe={source.recipe} />
            ) : (
              <NotesEditor notes={source.notes} onSave={source.onNotesChange} onValueChange={source.onNotesInput} />
            )}
          </ScrollIntoViewContext.Provider>
          {source.mode === 'edit' ? (
            <RelatedRecipesSection recipeId={source.recipe.id} editing />
          ) : (
            <LocalRelatedRecipesSection related={source.related} onRelatedChange={source.onRelatedChange} />
          )}
          {source.mode === 'edit' ? (
            <View style={styles.editFooter}>
              <DeleteRecipeButton disabled={saving} onPress={source.onDeleteRecipe} />
            </View>
          ) : null}
        </ScrollView>
      </HiddenTopEdgeEffect>

      <IngredientEditSheet {...sections.ingredientSheetProps} />
      <StepEditSheet {...sections.stepSheetProps} />
    </KeyboardAvoidingView>
  )
}

export default EditView
