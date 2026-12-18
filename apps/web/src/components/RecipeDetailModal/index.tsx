import { errorMessage } from '@carrot/shared/api/errorMessage'
import { MAX_SERVINGS, MIN_SERVINGS } from '@carrot/shared/utils/servings'
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'
import {
  usePreferences,
  useRecipeServingPreference,
} from '@carrot/shared/hooks/usePreferences'
import { toast } from '@heroui/react'
import { EMPTY_TAXONOMY, type RecipeTaxonomy } from '@carrot/shared/taxonomy'
import type { RecipeOut, SaveComponent } from '@carrot/shared/types'
import { fetchRecipe, updateRecipe } from '../../api/client'
import { getConflictInfo } from '@carrot/shared/api/errors'
import { useAuth } from '../../context/useAuth'
import { usePageTitle } from '../../hooks/usePageTitle'
import { useHousehold } from '../../context/useHousehold'
import AssignToMealPlanModal from '../AssignToMealPlanModal'
import { buildRecipeUpdateFromDraft, toEditState, type Mode } from './helpers'
import { useEnterEditMode } from './useEnterEditMode'
import { useIngredientSubstitution } from './useIngredientSubstitution'
import { useThumbnailUpload } from './useThumbnailUpload'
import { useRecipeFavourite } from './useRecipeFavourite'
import { useRecipeDeletion } from './useRecipeDeletion'
import { useRecipeDraft } from './useRecipeDraft'
import { useDraftBackup } from './useDraftBackup'
import { loadDraftBackup, clearDraftBackup } from '../../utils/draftBackup'
import {
  useRecipeEditLock,
  type RecipeLockedConflict,
} from './useRecipeEditLock'
import { useRecipeNotes } from './useRecipeNotes'
import { useScreenWakeLock } from './useScreenWakeLock'
import { useShoppingListActions } from './useShoppingListActions'
import { useStepRequestScroll } from './useStepRequestScroll'
import CookMode from './CookMode'
import type { StepRequest } from './cookStart'
import PopupRelatedSection from './PopupRelatedSection'
import RecipeEditLayout from './RecipeEditLayout'
import RecipeNotices from './RecipeNotices'
import RecipeViewLayout from './RecipeViewLayout'
import RecipeDetailLoadingView from './RecipeDetailLoadingView'
import RecipeModalFrame from './RecipeModalFrame'

interface RecipeDetailModalProps {
  isExiting?: boolean
  recipe: RecipeOut | null
  onClose: () => void
  onUpdated?: (r: RecipeOut) => void
  onDeleted?: (id: string) => void
  onOpenRecipe?: (id: string) => void
  initialMode?: Mode
  activeAllergens?: string[]
  stepRequest?: StepRequest | null
  onStepHandled?: () => void
  cookModeOpen?: boolean
  onOpenCookMode?: () => void
  onCloseCookMode?: () => void
}

const RecipeDetailModal = ({
  isExiting = false,
  recipe,
  onClose,
  onUpdated,
  onDeleted,
  onOpenRecipe,
  initialMode,
  activeAllergens = [],
  stepRequest,
  onStepHandled,
  cookModeOpen = false,
  onOpenCookMode,
  onCloseCookMode,
}: RecipeDetailModalProps) => {
  const { t } = useTranslation()
  usePageTitle(recipe?.title)
  const handleClose = () => {
    if (isExiting) return
    onClose()
  }
  const handleModalOpenChange = (open: boolean) => {
    if (!open) handleClose()
  }
  const wakeLock = useScreenWakeLock(Boolean(recipe))
  const { preferences, isLoading: preferencesLoading } = usePreferences()
  const { user } = useAuth()
  const { households, activeHouseholdId } = useHousehold()
  const [mode, setMode] = useState<Mode>('view')
  const { localFavourite, handleToggleFavourite } = useRecipeFavourite(
    recipe,
    onUpdated
  )
  const [mealPlanOpen, setMealPlanOpen] = useState(false)
  const [checkedIngredients, setCheckedIngredients] = useState<Set<string>>(
    new Set()
  )
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const unitSystem = preferences?.unit_system ?? 'metric'
  const [showOriginal, setShowOriginal] = useState(false)
  const recipeId = recipe?.id
  const [originalResetId, setOriginalResetId] = useState(recipeId)
  if (originalResetId !== recipeId) {
    setOriginalResetId(recipeId)
    setShowOriginal(false)
  }
  const toggleShowOriginal = useCallback(
    () => setShowOriginal((current) => !current),
    []
  )
  const originalServings = recipe?.servings ?? null
  const { selectedServings, setServings } = useRecipeServingPreference(
    recipe?.id,
    originalServings,
    () => toast.danger(t('common.somethingWentWrong'), { timeout: 4000 })
  )
  const servingScale =
    recipe?.servings && selectedServings
      ? selectedServings / recipe.servings
      : 1

  const { draft, setDraft, ...draftActions } = useRecipeDraft()
  const { setThumbnailUrl } = draftActions
  const { imgUploading, fileInputRef, handleThumbnailFile } =
    useThumbnailUpload(recipe?.id, setThumbnailUrl)
  const [taxonomy, setTaxonomy] = useState<RecipeTaxonomy>(
    recipe?.taxonomy ?? EMPTY_TAXONOMY
  )
  const notes = useRecipeNotes(recipe, onUpdated)
  const { resetNotes } = notes
  const shopping = useShoppingListActions(recipe, unitSystem, servingScale)
  const deletion = useRecipeDeletion({
    recipe,
    activeHouseholdId,
    onDeleted,
    onClose,
    onBusyChange: (isBusy) => {
      setBusy(isBusy)
      if (isBusy) setError(null)
    },
    onFailed: (message) => {
      setError(message)
      setMode('editing')
    },
  })

  const userIdRef = useRef(user?.id)
  useLayoutEffect(() => {
    userIdRef.current = user?.id
  })
  const recipeRef = useRef(recipe)
  useLayoutEffect(() => {
    recipeRef.current = recipe
  })

  const discardDraft = useCallback(() => {
    const latest = recipeRef.current
    if (!latest) return
    setDraft(toEditState(latest))
    setTaxonomy(latest.taxonomy ?? EMPTY_TAXONOMY)
    resetNotes(latest.notes ?? '')
    setMode('view')
    setError(null)
  }, [setDraft, resetNotes])

  const handleLocked = useCallback(
    ({ editor, sameUser }: RecipeLockedConflict) => {
      const title = sameUser
        ? t('recipes.editLockedOwnDeviceTitle')
        : t('recipes.editLockedTitle', { name: editor })
      const description = sameUser
        ? t('recipes.editLockedOwnDeviceMessage')
        : t('recipes.editLockedMessage')
      toast.danger(title, { description, timeout: 5000 })
      discardDraft()
    },
    [t, discardDraft]
  )

  const handleRecipeChanged = useCallback(() => {
    toast.danger(t('recipes.recipeChangedTitle'), {
      description: t('recipes.recipeChangedMessage'),
      timeout: 0,
      actionProps: { children: t('recipes.reload'), onPress: discardDraft },
    })
  }, [t, discardDraft])

  const { expectedVersionRef } = useRecipeEditLock({
    recipeId: recipe?.id,
    editVersion: recipe?.edit_version,
    active: Boolean(recipe) && mode !== 'view',
    onLocked: handleLocked,
  })

  // With the lock held nobody else can change the recipe, so re-read it now:
  // the draft and the version the save is checked against both come from the
  // same fresh copy instead of whatever the modal was opened with.
  const handleLockAcquired = useCallback(async () => {
    const opened = recipeRef.current
    if (!opened) return
    let latest = opened
    try {
      latest = await fetchRecipe(opened.id)
    } catch {
      // Fall back to the copy on screen; the save's version check still guards it.
    }
    if (recipeRef.current?.id !== latest.id) return
    if (latest.edit_version !== opened.edit_version) onUpdated?.(latest)
    const fresh = toEditState(latest)
    setDraft(fresh)
    setTaxonomy(latest.taxonomy ?? EMPTY_TAXONOMY)
    resetNotes(latest.notes ?? '')
    expectedVersionRef.current = latest.edit_version
    setMode('editing')

    // Unsaved edits from a session that expired mid-edit: restore them, offering a discard.
    const userId = userIdRef.current
    const backup = userId ? loadDraftBackup(userId, latest.id) : null
    if (userId && backup) {
      if (
        backup.editVersion !== latest.edit_version ||
        JSON.stringify(backup.draft) === JSON.stringify(fresh)
      ) {
        clearDraftBackup(userId, latest.id)

        return
      }
      setDraft(backup.draft)
      toast(t('recipes.draftRestored'), {
        timeout: 8000,
        actionProps: {
          children: t('recipes.draftDiscard'),
          onPress: () => setDraft(fresh),
        },
      })
    }
  }, [setDraft, resetNotes, onUpdated, expectedVersionRef, t])

  const { editPending, enterEditMode } = useEnterEditMode(
    recipe?.id,
    handleLockAcquired,
    handleLocked
  )
  const { handleReplaceIngredient, handleRestoreIngredient } =
    useIngredientSubstitution({
      recipe,
      localNotes: notes.localNotes,
      onUpdated,
      setDraft,
    })

  const dirty = useMemo(
    () =>
      Boolean(recipe && draft) &&
      (JSON.stringify(draft) !== JSON.stringify(toEditState(recipe!)) ||
        JSON.stringify(taxonomy) !== JSON.stringify(recipe!.taxonomy)),
    [draft, recipe, taxonomy]
  )

  useDraftBackup({
    userId: user?.id,
    recipeId: recipe?.id,
    editVersion: recipe?.edit_version,
    draft,
    active: mode === 'editing' && dirty,
  })

  const { resetSessionAdded } = shopping

  // Resets local edit state (including a ref inside resetNotes) for the newly opened recipe.
  useEffect(() => {
    if (recipe) {
      setDraft(toEditState(recipe))
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setTaxonomy(recipe.taxonomy ?? EMPTY_TAXONOMY)
      resetNotes(recipe.notes ?? '')
      setMode(initialMode ?? 'view')
      setMealPlanOpen(false)
      resetSessionAdded()
      setCheckedIngredients(new Set())
      setError(null)
    }
    // Reset only when the opened recipe or mode changes, not on every refetch of the same recipe (would discard edits).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recipe?.id, initialMode])

  // Scroll to and highlight the requested step once the modal has animated in,
  // then consume the request. In cook mode, CookMode consumes it instead.
  const inCookMode =
    cookModeOpen &&
    Boolean(recipe?.components.some((component) => component.steps.length > 0))
  useStepRequestScroll(
    stepRequest,
    Boolean(recipe) && !preferencesLoading && !inCookMode,
    onStepHandled
  )

  // Units and servings come from the preferences, so showing the recipe before they load would rewrite its amounts.
  if (!recipe || !draft || preferencesLoading)
    // Same tree shape as the loaded return below, so the frame (and its backdrop) stays mounted across the swap.
    return (
      <>
        {null}
        <RecipeModalFrame
          label={t('common.loading')}
          onOpenChange={handleModalOpenChange}
        >
          <RecipeDetailLoadingView onClose={handleClose} />
        </RecipeModalFrame>
        {null}
      </>
    )
  const r = recipe
  if (
    cookModeOpen &&
    r.components.some((component) => component.steps.length > 0)
  ) {
    return (
      <CookMode
        recipe={r}
        stepRequest={stepRequest}
        onStepHandled={onStepHandled}
        onClose={onCloseCookMode ?? onClose}
        unitSystem={unitSystem}
        showOriginal={showOriginal}
        onToggleShowOriginal={toggleShowOriginal}
        servingScale={servingScale}
      />
    )
  }

  const components = r.components as SaveComponent[]

  const handleSave = async () => {
    setBusy(true)
    setError(null)
    try {
      const updated = await updateRecipe(r.id, {
        ...buildRecipeUpdateFromDraft(draft, r, notes.localNotes, taxonomy),
        expected_edit_version: expectedVersionRef.current,
      })
      toast.success(t('recipes.recipeUpdated'), { timeout: 3000 })
      onUpdated?.(updated)
      if (updated.servings !== null) setServings(updated.servings)
      setMode('view')
    } catch (err) {
      const conflict = getConflictInfo(err)
      if (conflict?.code === 'recipe_locked') handleLocked(conflict)
      else if (conflict?.code === 'recipe_changed') handleRecipeChanged()
      else setError(errorMessage(err, t, 'recipes.failedToSave'))
    } finally {
      setBusy(false)
    }
  }

  const handleDecreaseServings = () => {
    if (selectedServings !== null)
      setServings(Math.max(MIN_SERVINGS, selectedServings - 1))
  }

  const handleIncreaseServings = () => {
    if (selectedServings !== null)
      setServings(Math.min(MAX_SERVINGS, selectedServings + 1))
  }

  const handleToggleIngredient = (key: string) => {
    setCheckedIngredients((current) => {
      const next = new Set(current)
      if (next.has(key)) next.delete(key)
      else next.add(key)

      return next
    })
  }

  const cancelMode = () => {
    if (mode === 'editing') setDraft(toEditState(r))
    setMode('view')
    setError(null)
  }

  const handleCancelDelete = () => {
    setMode('editing')
    setError(null)
  }

  const openCookMode = onOpenCookMode ?? (() => {})
  const openMealPlan = () => setMealPlanOpen(true)
  const viewLayout = mode === 'view'
  const viewContent = (
    <RecipeViewLayout
      key={r.id}
      recipe={{ ...r, is_favourite: localFavourite ?? r.is_favourite }}
      components={components}
      unitSystem={unitSystem}
      showOriginal={showOriginal}
      onToggleShowOriginal={toggleShowOriginal}
      servingScale={servingScale}
      selectedServings={selectedServings}
      onDecreaseServings={handleDecreaseServings}
      onIncreaseServings={handleIncreaseServings}
      wakeLockActive={wakeLock.active}
      onToggleWakeLock={wakeLock.toggle}
      activeAllergens={activeAllergens}
      sessionAdded={shopping.sessionAdded}
      checkedIngredients={checkedIngredients}
      onToggleIngredient={handleToggleIngredient}
      onReplaceIngredient={handleReplaceIngredient}
      onRestoreIngredient={handleRestoreIngredient}
      onAddAllIngredients={shopping.handleAddAllUnifiedIngredients}
      onAddIngredient={shopping.handleAddIngredient}
      onToggleFavourite={handleToggleFavourite}
      onEdit={enterEditMode}
      editPending={editPending}
      onOpenMealPlan={openMealPlan}
      onOpenCookMode={openCookMode}
      onClose={handleClose}
      banners={<RecipeNotices recipe={r} error={error} hideAllergenNotice />}
      onOpenRecipe={onOpenRecipe}
      notes={notes.localNotes}
      onNotesChange={notes.setLocalNotes}
      onNotesBlur={notes.handleNotesSave}
      renderRelated={(desktop) => (
        <PopupRelatedSection
          recipeId={r.id}
          onOpen={(id) => onOpenRecipe?.(id)}
          desktop={desktop}
        />
      )}
    />
  )

  const linkedToActiveHousehold =
    !!activeHouseholdId && r.household_ids.includes(activeHouseholdId)
  const activeHousehold = households.find(
    (household) => household.id === activeHouseholdId
  )
  const isAuthor = !!user && r.author_id === user.id
  const editContent = (
    <RecipeEditLayout
      key={r.id}
      recipe={r}
      draft={draft}
      draftActions={draftActions}
      dirty={dirty}
      busy={busy}
      error={error}
      confirmingDelete={mode === 'confirming'}
      canDelete={linkedToActiveHousehold || isAuthor}
      householdName={
        linkedToActiveHousehold ? (activeHousehold?.name ?? null) : null
      }
      isAuthor={isAuthor}
      taxonomy={taxonomy}
      onTaxonomyChange={setTaxonomy}
      fileInputRef={fileInputRef}
      imgUploading={imgUploading}
      notes={notes.localNotes}
      onNotesChange={notes.setLocalNotes}
      onNotesBlur={notes.handleNotesSave}
      onSave={handleSave}
      onCancel={cancelMode}
      onRequestDelete={() => setMode('confirming')}
      onCancelDelete={handleCancelDelete}
      onRemoveFromHousehold={deletion.handleRemoveFromHousehold}
      onDeleteEverywhere={deletion.handleDeleteEverywhere}
      renderRelated={(desktop) => (
        <PopupRelatedSection
          recipeId={r.id}
          onOpen={(id) => onOpenRecipe?.(id)}
          desktop={desktop}
        />
      )}
    />
  )

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleThumbnailFile}
      />
      <RecipeModalFrame onOpenChange={handleModalOpenChange}>
        {viewLayout ? viewContent : editContent}
      </RecipeModalFrame>
      <AssignToMealPlanModal
        isOpen={mealPlanOpen}
        onClose={() => setMealPlanOpen(false)}
        recipeId={r.id}
      />
    </>
  )
}

export default RecipeDetailModal
