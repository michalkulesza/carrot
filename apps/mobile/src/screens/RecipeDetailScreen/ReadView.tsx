import { useEffect, useMemo, useState, type RefObject } from 'react'
import { ScrollView, View } from 'react-native'
import HiddenTopEdgeEffect from '../../components/HiddenTopEdgeEffect'
import { useTranslation } from 'react-i18next'
import type { EdgeInsets } from 'react-native-safe-area-context'
import { trackAllergenCheckingSeen } from '@carrot/shared/analytics'
import type { RecipeIssueCode, RecipeOut } from '@carrot/shared/types'
import { getConversionLegendMode, resolveUnitMode } from '@carrot/shared/utils/unitConversions'
import AddToMealPlanSheet, { type AddToMealPlanSheetHandle } from '../../components/AddToMealPlanSheet'
import { ConvertedAmountProvider } from '../../components/ConvertedAmount/ConvertedAmountProvider'
import { useLatchedTrue } from '../../hooks/useLatchedTrue'
import DeferredSections from './DeferredSections'
import FadeSection from './FadeSection'
import GroceryModeBar from './GroceryModeBar'
import { getGroceryBarClearance } from './groceryLayout'
import HeroImage from './HeroImage'
import { IngredientSwapActionsContext } from './IngredientSwapContext'
import IngredientSwapSheet from './IngredientSwapSheet'
import IngredientsSection from './IngredientsSection'
import AllergenSummaryBox from './AllergenSummaryBox'
import NutritionStrip from './NutritionStrip'
import ReadingPrefsCard from './ReadingPrefsCard'
import RecipeIssueBanner from './RecipeIssueBanner'
import ScreenToast from './ScreenToast'
import ServesCookRow from './ServesCookRow'
import TaxonomySection from './TaxonomySection'
import TitleBlock from './TitleBlock'
import { buildIngredientGroups } from './helpers'
import { styles } from './styles'
import { useGroceryMode } from './useGroceryMode'
import { useIngredientSwap } from './useIngredientSwap'
import { useScrollToStep, type StepFocusTarget } from './useScrollToStep'
import { KEYBOARD_SCROLL_EVENT_THROTTLE, useKeyboardScroll } from './useKeyboardScroll'

interface ReadViewProps {
  recipe: RecipeOut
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
  mealPlanSheetRef: RefObject<AddToMealPlanSheetHandle | null>
  onRecipeRemoved: () => void
  contentReady: boolean
  focusTarget: StepFocusTarget | null
}

const ReadView = ({
  recipe,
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
  mealPlanSheetRef,
  onRecipeRemoved,
  contentReady,
  focusTarget,
}: ReadViewProps) => {
  const { t } = useTranslation()
  const [stagedMount] = useState(!contentReady)
  const hasScalableServings = recipe.servings !== null && recipe.servings > 0
  const hasSteps = recipe.components.some((component) => component.steps.length > 0)
  const servingScale = recipe.servings && selectedServings ? selectedServings / recipe.servings : 1
  const visibleServings = hasScalableServings ? selectedServings : null

  const recipeChecking = recipe.allergen_status === 'checking'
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

  const groceryMode = useGroceryMode(entries)
  const swap = useIngredientSwap({ recipe, entries, activeAllergens, servingScale, onRecipeRemoved })
  const keyboardScroll = useKeyboardScroll()
  const handleFocusRow = useScrollToStep({
    scrollRef: keyboardScroll.scrollRef,
    offsetRef: keyboardScroll.offsetRef,
    topInset: insets.top,
    focusKey: focusTarget?.key ?? null,
  })
  const swapSheetMounted = useLatchedTrue(swap.plan !== null)

  const toastMessage =
    groceryMode.toastCount !== null ? t('recipes.addedItemsToast', { count: groceryMode.toastCount }) : null

  const scrollBottomPadding = groceryMode.active ? getGroceryBarClearance(insets.bottom) : insets.bottom
  const scrollContentStyle = { paddingBottom: scrollBottomPadding }

  return (
    <ConvertedAmountProvider>
      <View style={styles.container}>
        <HiddenTopEdgeEffect>
          <ScrollView
            ref={keyboardScroll.scrollRef}
            style={styles.scroll}
            contentContainerStyle={scrollContentStyle}
            contentInsetAdjustmentBehavior="never"
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="interactive"
            automaticallyAdjustKeyboardInsets
            onScroll={keyboardScroll.handleScroll}
            onTouchStart={keyboardScroll.handleTouchStart}
            scrollEventThrottle={KEYBOARD_SCROLL_EVENT_THROTTLE}
          >
            <HeroImage
              title={recipe.title}
              thumbnailUrl={recipe.thumbnail_url}
              topInset={insets.top}
              errored={heroImageErrored}
              onError={setHeroImageErrored}
            />

            <View style={styles.titleBlock}>
              <TitleBlock recipe={recipe} onToggleFavourite={handleToggleFavourite} onDeleteRecipe={onDeleteRecipe} />
              <TaxonomySection taxonomy={recipe.taxonomy} />
              <RecipeIssueBanner issueCodes={recipe.issue_codes ?? []} sourceUrl={recipe.source_url} onDismiss={onDismissIssue} />
              <AllergenSummaryBox
                components={recipe.components}
                activeAllergens={activeAllergens}
                recipeId={recipe.id}
                status={recipe.allergen_status}
              />
              <NutritionStrip recipe={recipe} />
              <ServesCookRow
                servings={visibleServings}
                hasSteps={hasSteps}
                onDecreaseServings={handleDecreaseServings}
                onIncreaseServings={handleIncreaseServings}
                onOpenCookMode={onOpenCookMode}
              />
              <ReadingPrefsCard
                keepScreenOn={keepScreenOn}
                fontSizeIndex={fontSizeIndex}
                onToggleKeepScreenOn={handleToggleKeepScreenOn}
                onFontSizeChange={handleFontSizeChange}
              />
            </View>

            <FadeSection animate={!stagedMount}>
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
                />
              </IngredientSwapActionsContext.Provider>
            </FadeSection>
            {contentReady ? (
              <DeferredSections
                recipe={recipe}
                unitMode={unitMode}
                fontSizeIndex={fontSizeIndex}
                scrollIntoViewActions={keyboardScroll.actions}
                focusTarget={focusTarget}
                onFocusRow={handleFocusRow}
              />
            ) : null}
          </ScrollView>
        </HiddenTopEdgeEffect>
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
      </View>
    </ConvertedAmountProvider>
  )
}

export default ReadView
