import { useCallback, useEffect, useMemo, useState, type RefObject } from 'react'
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import type { EdgeInsets } from 'react-native-safe-area-context'
import { trackAllergenCheckingSeen } from '@carrot/shared/analytics'
import { useAiConsent } from '@carrot/shared/hooks/useAiConsent'
import type { RecipeIssueCode, RecipeOut } from '@carrot/shared/types'
import { getConversionLegendMode, resolveUnitMode } from '@carrot/shared/utils/unitConversions'
import AddToMealPlanSheet, { type AddToMealPlanSheetHandle } from '../../components/AddToMealPlanSheet'
import { ConvertedAmountProvider } from '../../components/ConvertedAmount/ConvertedAmountProvider'
import HiddenTopEdgeEffect from '../../components/HiddenTopEdgeEffect'
import { useLatchedTrue } from '../../hooks/useLatchedTrue'
import AllergenSummaryBox from './AllergenSummaryBox'
import DeferredSections from './DeferredSections'
import DimmedWhileEditing from './DimmedWhileEditing'
import EditHero from './EditHero'
import EditIngredientsSection from './EditIngredientsSection'
import EditStatsGrid from './EditStatsGrid'
import EditTitleBlock from './EditTitleBlock'
import FadeSection from './FadeSection'
import GroceryModeBar from './GroceryModeBar'
import { getGroceryBarClearance } from './groceryLayout'
import HeroImage from './HeroImage'
import IngredientEditSheet from './IngredientEditSheet'
import { IngredientSwapActionsContext } from './IngredientSwapContext'
import IngredientSwapSheet from './IngredientSwapSheet'
import IngredientsSection from './IngredientsSection'
import NutritionStrip from './NutritionStrip'
import ReadingPrefsCard from './ReadingPrefsCard'
import RecipeIssueBanner from './RecipeIssueBanner'
import ScreenToast from './ScreenToast'
import ServesCookRow from './ServesCookRow'
import StepEditSheet from './StepEditSheet'
import TaxonomySection from './TaxonomySection'
import TitleBlock from './TitleBlock'
import { buildIngredientGroups, collectMatchedAllergens } from './helpers'
import { styles } from './styles'
import type { useEditDraft } from './useEditDraft'
import { useEditSections } from './useEditSections'
import { useGroceryMode } from './useGroceryMode'
import { useIngredientSwap } from './useIngredientSwap'
import { KEYBOARD_SCROLL_EVENT_THROTTLE } from './useKeyboardScroll'
import type { RecipePageScroll } from './useRecipePageScroll'
import { useScrollToStep, type StepFocusTarget } from './useScrollToStep'

interface RecipePageProps {
  recipe: RecipeOut
  editDraft: ReturnType<typeof useEditDraft>
  scroll: RecipePageScroll
  activeAllergens: string[]
  selectedServings: number | null
  unitSetting: string
  showOriginalUnits: boolean
  fontSizeIndex: number
  keepScreenOn: boolean
  insets: EdgeInsets
  heroImageErrored: boolean
  setHeroImageErrored: (errored: boolean) => void
  handleToggleKeepScreenOn: (val: boolean) => void
  handleFontSizeChange: (index: number) => void
  handleToggleFavourite: () => void
  handleDecreaseServings: () => void
  handleIncreaseServings: () => void
  onOpenCookMode: () => void
  onDismissIssue: (issueCode: RecipeIssueCode) => Promise<void>
  onDeleteRecipe: () => void
  canDeleteRecipe: boolean
  mealPlanSheetRef: RefObject<AddToMealPlanSheetHandle | null>
  onRecipeRemoved: () => void
  contentReady: boolean
  focusTarget: StepFocusTarget | null
}

const KEYBOARD_BEHAVIOR = Platform.OS === 'ios' ? 'padding' : 'height'
const EDIT_BOTTOM_PADDING = 40
const NO_ISSUES: RecipeIssueCode[] = []

// One persistent ScrollView for read and edit: sections swap their form in place so the scroll position can be kept.
const RecipePage = ({
  recipe,
  editDraft,
  scroll,
  activeAllergens,
  selectedServings,
  unitSetting,
  showOriginalUnits,
  fontSizeIndex,
  keepScreenOn,
  insets,
  heroImageErrored,
  setHeroImageErrored,
  handleToggleKeepScreenOn,
  handleFontSizeChange,
  handleToggleFavourite,
  handleDecreaseServings,
  handleIncreaseServings,
  onOpenCookMode,
  onDismissIssue,
  onDeleteRecipe,
  canDeleteRecipe,
  mealPlanSheetRef,
  onRecipeRemoved,
  contentReady,
  focusTarget,
}: RecipePageProps) => {
  const { t } = useTranslation()
  const { editing, draft, saving } = editDraft
  const { keyboardScroll, anchor } = scroll
  const [stagedMount] = useState(!contentReady)
  const [toggledGroups, setToggledGroups] = useState<ReadonlySet<string>>(() => new Set())
  const handleToggleGroup = useCallback((key: string) => {
    setToggledGroups((prev) => {
      const next = new Set(prev)

      if (!next.delete(key)) next.add(key)

      return next
    })
  }, [])
  const editDraftValue = editing ? draft : null
  const hasScalableServings = recipe.servings !== null && recipe.servings > 0
  const hasSteps = recipe.components.some((component) => component.steps.length > 0)
  const servingScale = recipe.servings && selectedServings ? selectedServings / recipe.servings : 1
  const visibleServings = hasScalableServings ? selectedServings : null

  const { isOff: isAiOff } = useAiConsent()
  // With AI off an unchecked recipe must neither spin forever nor read as free of the user's allergens.
  const recipeChecking = recipe.allergen_status === 'checking' && !isAiOff
  const allergensNotChecked =
    isAiOff &&
    activeAllergens.length > 0 &&
    (recipe.allergen_status === 'checking' || recipe.allergen_status === 'unknown')
  const unitMode = resolveUnitMode(unitSetting, showOriginalUnits)
  const showingOriginal = unitMode === 'original'
  const unitView = useMemo(
    () => ({ servingScale, unitSetting, showingOriginal }),
    [servingScale, unitSetting, showingOriginal],
  )
  const conversionSetting = useMemo(
    () => getConversionLegendMode(recipe.components, unitSetting, showingOriginal),
    [recipe.components, unitSetting, showingOriginal],
  )
  const groups = useMemo(
    () => buildIngredientGroups(recipe.components, unitMode, unitSetting, servingScale, recipeChecking),
    [recipe.components, unitMode, unitSetting, servingScale, recipeChecking],
  )
  const entries = useMemo(() => groups.flatMap((group) => group.entries), [groups])
  const hasCheckingLine = useMemo(() => entries.some((entry) => entry.checking), [entries])

  useEffect(() => {
    if (hasCheckingLine) trackAllergenCheckingSeen(recipe.id, 'line')
  }, [hasCheckingLine, recipe.id])

  const hasAllergenSummary = useMemo(
    () =>
      recipeChecking ||
      allergensNotChecked ||
      recipe.allergen_status === 'uncertain' ||
      collectMatchedAllergens(recipe.components, activeAllergens).length > 0,
    [recipeChecking, allergensNotChecked, recipe.allergen_status, recipe.components, activeAllergens],
  )

  const groceryMode = useGroceryMode(entries)
  const swap = useIngredientSwap({ recipe, entries, activeAllergens, servingScale, onRecipeRemoved })
  const sections = useEditSections({
    draft,
    active: editing,
    checkingRecipe: editing ? recipe : null,
    storedRecipe: recipe,
    unitMode,
    handleServingsChange: editDraft.handleServingsChange,
    updateComp: editDraft.updateComp,
    setIngredient: editDraft.setIngredient,
    setStatedEquivalent: editDraft.setStatedEquivalent,
    setIngredientCategory: editDraft.setIngredientCategory,
    addIngredient: editDraft.addIngredient,
    removeIngredient: editDraft.removeIngredient,
    setStep: editDraft.setStep,
    addStep: editDraft.addStep,
    removeStep: editDraft.removeStep,
    setDraft: editDraft.setDraft,
  })

  // Read-only state does not carry into edit mode: leave grocery mode and close the swap sheet.
  // (The meal-plan sheet is not rendered while editing, which closes it.)
  const cancelGroceryMode = groceryMode.handleCancel
  const resetSwap = swap.reset
  useEffect(() => {
    if (!editing) return
    cancelGroceryMode()
    resetSwap()
  }, [editing, cancelGroceryMode, resetSwap])

  const handleFocusRow = useScrollToStep({
    scrollRef: keyboardScroll.scrollRef,
    offsetRef: keyboardScroll.offsetRef,
    topInset: insets.top,
    focusKey: focusTarget?.key ?? null,
  })
  const swapSheetMounted = useLatchedTrue(swap.plan !== null)
  // The edit sheets mount the first time they open (and unmount on leaving edit mode) so the read -> edit switch stays light.
  const ingredientSheetMounted = useLatchedTrue(sections.ingredientSheetProps.visible, !editing)
  const stepSheetMounted = useLatchedTrue(sections.stepSheetProps.visible, !editing)

  const toastMessage =
    groceryMode.toastCount !== null ? t('recipes.addedItemsToast', { count: groceryMode.toastCount }) : null

  const readFooterPadding = canDeleteRecipe ? EDIT_BOTTOM_PADDING : 0
  const readBottomPadding = groceryMode.active ? getGroceryBarClearance(insets.bottom) : insets.bottom + readFooterPadding
  const contentPaddingStyle = { paddingBottom: editing ? EDIT_BOTTOM_PADDING + insets.bottom : readBottomPadding }
  // Held while switching modes so the swap cannot shrink the content and make iOS clamp the offset.
  const scrollContentStyle = anchor.holdHeight === null ? undefined : { minHeight: anchor.holdHeight }
  const issueCodes = recipe.issue_codes ?? NO_ISSUES

  return (
    <ConvertedAmountProvider>
      <KeyboardAvoidingView style={styles.container} behavior={KEYBOARD_BEHAVIOR} enabled={editing}>
        <HiddenTopEdgeEffect>
          <ScrollView
            ref={keyboardScroll.scrollRef}
            style={styles.scroll}
            contentContainerStyle={scrollContentStyle}
            contentInsetAdjustmentBehavior="never"
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode={editing ? 'on-drag' : 'interactive'}
            automaticallyAdjustKeyboardInsets={!editing}
            // Off: taps in the transparent header region triggered iOS's status-bar scroll-to-top.
            scrollsToTop={false}
            onScroll={keyboardScroll.handleScroll}
            onTouchStart={keyboardScroll.handleTouchStart}
            scrollEventThrottle={KEYBOARD_SCROLL_EVENT_THROTTLE}
            onContentSizeChange={anchor.handleContentSizeChange}
            onLayout={anchor.handleLayout}
          >
            <View style={contentPaddingStyle} onLayout={anchor.handleNaturalLayout}>
              <View ref={anchor.register('hero')} collapsable={false}>
                {editDraftValue ? (
                  <EditHero
                    title={editDraftValue.title}
                    thumbnailUrl={editDraftValue.thumbnail_url}
                    topInset={insets.top}
                    errored={editDraft.thumbErrored}
                    uploading={editDraft.uploadingThumb}
                    onError={editDraft.setThumbErrored}
                    onPickThumbnail={editDraft.handlePickThumbnail}
                  />
                ) : (
                  <HeroImage
                    title={recipe.title}
                    thumbnailUrl={recipe.thumbnail_url}
                    topInset={insets.top}
                    errored={heroImageErrored}
                    onError={setHeroImageErrored}
                  />
                )}
              </View>

              <View style={styles.titleBlock}>
                <View ref={anchor.register('title')} collapsable={false}>
                  {editDraftValue ? (
                    <EditTitleBlock
                      recipe={recipe}
                      title={editDraftValue.title}
                      onTitleChange={sections.handleTitleChange}
                      onDeleteRecipe={onDeleteRecipe}
                      reserveFavouriteSpace
                    />
                  ) : (
                    <TitleBlock recipe={recipe} onToggleFavourite={handleToggleFavourite} onDeleteRecipe={onDeleteRecipe} />
                  )}
                </View>
                <View ref={anchor.register('taxonomy')} collapsable={false}>
                  <TaxonomySection
                    taxonomy={editDraftValue ? editDraftValue.taxonomy : recipe.taxonomy}
                    onChange={editDraftValue ? sections.handleTaxonomyChange : undefined}
                  />
                </View>
                {issueCodes.length > 0 ? (
                  <DimmedWhileEditing active={editing}>
                    <RecipeIssueBanner issueCodes={issueCodes} sourceUrl={recipe.source_url} onDismiss={onDismissIssue} />
                  </DimmedWhileEditing>
                ) : null}
                {hasAllergenSummary ? (
                  <DimmedWhileEditing active={editing}>
                    <AllergenSummaryBox
                      components={recipe.components}
                      activeAllergens={activeAllergens}
                      recipeId={recipe.id}
                      status={recipe.allergen_status}
                      notChecked={allergensNotChecked}
                    />
                  </DimmedWhileEditing>
                ) : null}
                <View ref={anchor.register('stats')} collapsable={false}>
                  {editDraftValue ? (
                    <EditStatsGrid values={sections.nutritionValues} onChange={editDraft.handleNutritionChange} />
                  ) : (
                    <NutritionStrip recipe={recipe} />
                  )}
                </View>
                <View ref={anchor.register('serves')} collapsable={false}>
                  <ServesCookRow
                    servings={editDraftValue ? sections.servings : visibleServings}
                    hasSteps={hasSteps}
                    onDecreaseServings={editDraftValue ? sections.handleDecreaseServings : handleDecreaseServings}
                    onIncreaseServings={editDraftValue ? sections.handleIncreaseServings : handleIncreaseServings}
                    onOpenCookMode={onOpenCookMode}
                    editing={editing}
                  />
                </View>
                <DimmedWhileEditing active={editing}>
                  <ReadingPrefsCard
                    keepScreenOn={keepScreenOn}
                    fontSizeIndex={fontSizeIndex}
                    onToggleKeepScreenOn={handleToggleKeepScreenOn}
                    onFontSizeChange={handleFontSizeChange}
                  />
                </DimmedWhileEditing>
              </View>

              <FadeSection animate={!stagedMount}>
                <View ref={anchor.register('ingredients')} collapsable={false}>
                  {editDraftValue ? (
                    <EditIngredientsSection
                      components={editDraftValue.components}
                      checkingLines={sections.checkingLines}
                      showOriginalUnitsCaption={sections.showOriginalUnitsCaption}
                      fontSizeIndex={fontSizeIndex}
                      onNameChange={sections.handleGroupNameChange}
                      onOpenIngredient={sections.ingredientSheet.open}
                      onAddIngredient={sections.ingredientSheet.addAndOpen}
                      registerAnchor={anchor.register}
                    />
                  ) : (
                    <IngredientSwapActionsContext.Provider value={swap.actions}>
                      <IngredientsSection
                        groups={groups}
                        entries={entries}
                        groceryMode={groceryMode.active}
                        selectedKeys={groceryMode.selectedKeys}
                        allSelected={groceryMode.allSelected}
                        onToggleSelected={groceryMode.handleToggle}
                        onToggleAll={groceryMode.handleToggleAll}
                        onEnterGroceryMode={groceryMode.handleEnter}
                        activeAllergens={activeAllergens}
                        fontSizeIndex={fontSizeIndex}
                        swapState={swap.state}
                        selectedCount={groceryMode.selectedCount}
                        contentReady={contentReady}
                        stagedMount={stagedMount}
                        unitView={unitView}
                        conversionSetting={conversionSetting}
                        toggledGroups={toggledGroups}
                        onToggleGroup={handleToggleGroup}
                        registerAnchor={anchor.register}
                      />
                    </IngredientSwapActionsContext.Provider>
                  )}
                </View>
              </FadeSection>
              {contentReady || editing ? (
                <DeferredSections
                  recipe={recipe}
                  unitMode={unitMode}
                  fontSizeIndex={fontSizeIndex}
                  scrollIntoViewActions={keyboardScroll.actions}
                  focusTarget={focusTarget}
                  onFocusRow={handleFocusRow}
                  registerAnchor={anchor.register}
                  editing={editing}
                  draft={draft}
                  saving={saving}
                  onOpenStep={sections.stepSheet.open}
                  onAddStep={sections.stepSheet.addAndOpen}
                  onDeleteRecipe={onDeleteRecipe}
                  canDeleteRecipe={canDeleteRecipe}
                />
              ) : null}
            </View>
          </ScrollView>
        </HiddenTopEdgeEffect>
        {editing ? (
          <>
            {ingredientSheetMounted ? <IngredientEditSheet {...sections.ingredientSheetProps} /> : null}
            {stepSheetMounted ? <StepEditSheet {...sections.stepSheetProps} /> : null}
          </>
        ) : (
          <>
            <AddToMealPlanSheet ref={mealPlanSheetRef} recipe={recipe} />
            {contentReady ? (
              <GroceryModeBar
                active={groceryMode.active}
                count={groceryMode.selectedCount}
                onCancel={groceryMode.handleCancel}
                onConfirm={groceryMode.handleConfirm}
              />
            ) : null}
            {swapSheetMounted ? (
              <IngredientSwapSheet
                plan={swap.plan}
                onConfirm={swap.handleConfirmSwap}
                onDismiss={swap.handleDismissSheet}
                onRetry={swap.handleRetrySubstitute}
              />
            ) : null}
            {toastMessage !== null ? <ScreenToast message={toastMessage} onUndo={groceryMode.handleUndo} /> : null}
          </>
        )}
      </KeyboardAvoidingView>
    </ConvertedAmountProvider>
  )
}

export default RecipePage
