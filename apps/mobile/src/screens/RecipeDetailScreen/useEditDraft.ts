import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Alert, AppState, Keyboard } from 'react-native'
import type { TFunction } from 'i18next'
import { useQueryClient } from '@tanstack/react-query'
import type { ApiClient } from '@carrot/shared/api/client'
import { getConflictInfo, getErrorStatus } from '@carrot/shared/api/errors'
import type { RecipeOut } from '@carrot/shared/types'
import { buildDraft, buildEditRecipeSaveRequest, hasInvalidQuantity, type EditDraft } from './helpers'
import { useDraftMutators } from './useDraftMutators'
import { useThumbnailPicker } from './useThumbnailPicker'
import { showRecipeChangedAlert, useRecipeEditLock } from './useRecipeEditLock'

const BACKGROUND_GRACE_MS = 30_000

export const useEditDraft = ({
  recipe,
  recipeId,
  autoEditParam,
  api,
  t,
  onSaveSuccess,
  onRecipeRemoved,
  runTransition,
}: {
  recipe: RecipeOut | undefined
  recipeId: string
  autoEditParam: string | undefined
  api: ApiClient
  t: TFunction
  onSaveSuccess: (updated: RecipeOut) => void
  onRecipeRemoved: () => void
  // Runs a mode switch with scroll anchoring; returns false (without running) while another switch is in progress.
  runTransition?: (apply: () => void) => boolean
}) => {
  const qc = useQueryClient()

  const [editing, setEditing] = useState(false)
  const [editPending, setEditPending] = useState(false)
  const [draft, setDraft] = useState<EditDraft | null>(null)
  const [saving, setSaving] = useState(false)
  const savedSnapshotRef = useRef('')
  const enterPendingRef = useRef(false)
  const editingRef = useRef(false)
  const savingRef = useRef(false)
  const draftRef = useRef<EditDraft | null>(null)
  draftRef.current = draft
  // Set whenever the app reaches `background`; handleEdit resets it before acquiring the lock.
  const backgroundedRef = useRef(false)
  // Unsaved draft kept in memory when the app was backgrounded mid-edit; restored on the next Edit if the recipe is unchanged.
  const keptDraftRef = useRef<{ draft: EditDraft; editVersion: number } | null>(null)
  // When the app went to background while editing (grace period start); null when not in a grace period.
  const backgroundAtRef = useRef<number | null>(null)
  // Bumped on every background so an in-flight return-from-background re-check can tell it is stale.
  const backgroundEpochRef = useRef(0)
  const recheckInFlightRef = useRef(false)
  // False after unmount so in-flight re-checks and saves stop before alerting or touching edit state.
  const mountedRef = useRef(true)
  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])
  const handleThumbnailUploaded = useCallback(
    (url: string) => setDraft((prev) => prev && { ...prev, thumbnail_url: url }),
    [],
  )
  const { uploadingThumb, thumbErrored, setThumbErrored, handlePickThumbnail } = useThumbnailPicker({
    recipeId,
    t,
    onUploaded: handleThumbnailUploaded,
  })
  const {
    updateComp,
    setIngredient,
    setStatedEquivalent,
    setIngredientCategory,
    addIngredient,
    removeIngredient,
    setStep,
    addStep,
    removeStep,
    handleNutritionChange,
    handleServingsChange,
  } = useDraftMutators(setDraft)
  const lock = useRecipeEditLock({ api, recipeId, editing, t })

  const switchMode = useCallback(
    (apply: () => void) => {
      if (!runTransition) {
        apply()

        return true
      }

      return runTransition(apply)
    },
    [runTransition],
  )

  const enterEditing = useCallback(async (animate: boolean) => {
    if (!recipe || editing || enterPendingRef.current) return
    enterPendingRef.current = true
    backgroundedRef.current = false
    setEditPending(true)

    const acquired = await lock.acquire(recipe.edit_version)

    enterPendingRef.current = false
    setEditPending(false)
    if (!acquired) return

    // The app was backgrounded while the lock request was in flight: don't hold the lock or enter edit mode.
    if (backgroundedRef.current) {
      lock.release()

      return
    }

    const applyEnter = () => {
      // The app was backgrounded while the scroll anchor was captured: don't hold the lock or enter edit mode.
      if (backgroundedRef.current) {
        lock.release()

        return
      }

      const initial = buildDraft(recipe)
      const kept = keptDraftRef.current
      keptDraftRef.current = null
      savedSnapshotRef.current = JSON.stringify(initial)
      if (kept && kept.editVersion !== recipe.edit_version) {
        Alert.alert(t('recipes.unsavedChangesDiscardedTitle'), t('recipes.unsavedChangesDiscardedMessage'))
      }
      setDraft(kept && kept.editVersion === recipe.edit_version ? kept.draft : initial)
      setThumbErrored(false)
      editingRef.current = true
      setEditing(true)
    }

    // The scroll anchor is captured inside the transition, i.e. after the lock was granted, not at tap time.
    if (animate && switchMode(applyEnter)) return
    if (animate) {
      // Another switch is running: don't hold a lock for an edit that cannot start.
      lock.release()

      return
    }
    applyEnter()
  }, [recipe, editing, lock, t, setThumbErrored, switchMode])

  const handleEdit = useCallback(() => enterEditing(true), [enterEditing])

  const exitEditing = useCallback(() => {
    keptDraftRef.current = null
    backgroundAtRef.current = null
    editingRef.current = false
    // Release the lock together with the state change so a keepalive can't re-take it in between.
    const apply = () => {
      setEditing(false)
      lock.release()
    }
    // If another switch is already running, still leave edit mode (without anchoring) rather than stay in it unlocked.
    if (!switchMode(apply)) apply()
  }, [lock, switchMode])

  const leaveEditingForBackground = useCallback(() => {
    if (!editingRef.current) return
    const current = draftRef.current
    const editVersion = lock.expectedVersionRef.current
    if (current && editVersion !== null && JSON.stringify(current) !== savedSnapshotRef.current) {
      keptDraftRef.current = { draft: current, editVersion }
    }
    Keyboard.dismiss()
    backgroundAtRef.current = null
    editingRef.current = false
    // Release right away (the transition's frames may not run while backgrounded); keepalives are already paused.
    lock.release()
    const apply = () => setEditing(false)
    if (!switchMode(apply)) apply()
  }, [lock, switchMode])

  // Back in the app within the grace period: re-take the lock and make sure the recipe didn't change meanwhile.
  const resumeAfterBackground = useCallback(async () => {
    if (recheckInFlightRef.current) return
    recheckInFlightRef.current = true
    const epoch = backgroundEpochRef.current
    const isStale = () => backgroundEpochRef.current !== epoch || !editingRef.current || !mountedRef.current
    try {
      const result = await lock.reacquire()
      if (isStale()) return
      if (result.status === 'locked') {
        lock.showLockedAlert(result.conflict)
        leaveEditingForBackground()
        return
      }
      if (result.status === 'acquired') {
        let latest: RecipeOut | null = null
        try {
          latest = await api.fetchRecipe(recipeId)
        } catch {
          // Network trouble: keep editing; the PUT's expected_edit_version and lock check still protect the recipe.
        }
        if (isStale()) return
        if (latest && latest.edit_version !== lock.expectedVersionRef.current) {
          qc.setQueryData<RecipeOut[]>(['recipes'], (prev) =>
            prev ? prev.map((r) => (r.id === latest.id ? latest : r)) : prev,
          )
          exitEditing()
          Alert.alert(t('recipes.unsavedChangesDiscardedTitle'), t('recipes.unsavedChangesDiscardedMessage'))
          return
        }
      }
      lock.resumeKeepalives()
    } finally {
      recheckInFlightRef.current = false
      // A background/active flip that arrived mid-check was skipped; handle the pending return now.
      if (backgroundAtRef.current !== null && AppState.currentState === 'active') void handleReturnRef.current()
    }
  }, [lock, api, recipeId, qc, exitEditing, t, leaveEditingForBackground])

  const handleReturn = useCallback(() => {
    const backgroundAt = backgroundAtRef.current
    if (backgroundAt === null || !editingRef.current || !mountedRef.current || recheckInFlightRef.current) return
    // A save in flight settles first; its finally re-runs this if the save failed.
    if (savingRef.current) return
    backgroundAtRef.current = null
    if (Date.now() - backgroundAt >= BACKGROUND_GRACE_MS) {
      leaveEditingForBackground()
      return
    }
    void resumeAfterBackground()
  }, [leaveEditingForBackground, resumeAfterBackground])
  const handleReturnRef = useRef(handleReturn)
  handleReturnRef.current = handleReturn

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        handleReturnRef.current()
        return
      }
      if (state !== 'background') return
      backgroundedRef.current = true
      backgroundEpochRef.current += 1
      if (!editingRef.current) return
      // Keep editing for a grace period; stop keepalives (no timer is relied on) so the lock lapses on its TTL.
      Keyboard.dismiss()
      lock.pauseKeepalives()
      backgroundAtRef.current = Date.now()
    })
    return () => subscription.remove()
  }, [lock])

  const autoEditAppliedRef = useRef(false)
  useEffect(() => {
    if (autoEditParam === '1' && recipe && !autoEditAppliedRef.current) {
      autoEditAppliedRef.current = true
      void enterEditing(false)
    }
  }, [autoEditParam, recipe, enterEditing])

  const isDirty = useMemo(
    () => draft !== null && JSON.stringify(draft) !== savedSnapshotRef.current,
    [draft],
  )

  const hasInvalidQty = useMemo(() => hasInvalidQuantity(draft), [draft])

  const handleCancelEdit = useCallback(() => {
    if (saving) return
    if (!isDirty) {
      exitEditing()
      return
    }
    Alert.alert(t('addRecipe.discardChangesTitle'), t('addRecipe.discardChangesMessage'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('addRecipe.discard'), style: 'destructive', onPress: exitEditing },
    ])
  }, [saving, isDirty, exitEditing, t])

  const handleReloadAfterConflict = useCallback(() => {
    void qc.invalidateQueries({ queryKey: ['recipes'] })
    exitEditing()
  }, [qc, exitEditing])

  const handleSaveError = useCallback((error: unknown) => {
    const conflict = getConflictInfo(error)

    if (conflict?.code === 'recipe_locked') {
      lock.showLockedAlert(conflict)
      return
    }

    if (conflict?.code === 'recipe_changed') {
      showRecipeChangedAlert(t, handleReloadAfterConflict)
      return
    }

    if (getErrorStatus(error) === 404) {
      onRecipeRemoved()
      return
    }

    lock.reportUnexpectedError(error, 'updateRecipe')
    Alert.alert(t('common.somethingWentWrong'), t('addRecipe.saveError'))
  }, [lock, t, handleReloadAfterConflict, onRecipeRemoved])

  const handleSaveEdit = useCallback(async () => {
    if (!draft || !recipe || saving || savingRef.current || hasInvalidQuantity(draft)) return
    savingRef.current = true
    setSaving(true)
    try {
      const payload = {
        ...buildEditRecipeSaveRequest(recipe, draft),
        expected_edit_version: lock.expectedVersionRef.current ?? undefined,
      }
      const updated = await api.updateRecipe(recipeId, payload)
      lock.expectedVersionRef.current = updated.edit_version
      qc.setQueryData<RecipeOut[]>(['recipes'], (prev) =>
        prev ? prev.map((r) => (r.id === updated.id ? updated : r)) : prev,
      )
      void qc.invalidateQueries({ queryKey: ['allergen-recheck-status'] })
      onSaveSuccess(updated)
      exitEditing()
    } catch (error) {
      handleSaveError(error)
    } finally {
      savingRef.current = false
      setSaving(false)
      // Backgrounded mid-save and the save failed: apply the grace check now if already back, else on return.
      if (AppState.currentState === 'active') handleReturn()
    }
  }, [draft, recipe, saving, api, recipeId, qc, lock, onSaveSuccess, exitEditing, handleSaveError, handleReturn])

  return {
    editing,
    draft,
    setDraft,
    saving,
    isDirty,
    hasInvalidQty,
    uploadingThumb,
    thumbErrored,
    setThumbErrored,
    handleEdit,
    editPending,
    handleCancelEdit,
    handleNutritionChange,
    handleServingsChange,
    updateComp,
    setIngredientCategory,
    setIngredient,
    setStatedEquivalent,
    addIngredient,
    removeIngredient,
    setStep,
    addStep,
    removeStep,
    handlePickThumbnail,
    handleSaveEdit,
  }
}
