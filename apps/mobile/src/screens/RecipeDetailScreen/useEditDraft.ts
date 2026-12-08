import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Alert, AppState, Keyboard } from 'react-native'
import type { TFunction } from 'i18next'
import { useQueryClient } from '@tanstack/react-query'
import type { ApiClient } from '@carrot/shared/api/client'
import { getConflictInfo, getErrorStatus } from '@carrot/shared/api/errors'
import type { RecipeOut } from '@carrot/shared/types'
import { buildDraft, buildEditRecipeSaveRequest, type EditDraft } from './helpers'
import { useDraftMutators } from './useDraftMutators'
import { useThumbnailPicker } from './useThumbnailPicker'
import { showRecipeChangedAlert, useRecipeEditLock } from './useRecipeEditLock'

export const useEditDraft = ({
  recipe,
  recipeId,
  autoEditParam,
  api,
  t,
  onSaveSuccess,
  onRecipeRemoved,
}: {
  recipe: RecipeOut | undefined
  recipeId: string
  autoEditParam: string | undefined
  api: ApiClient
  t: TFunction
  onSaveSuccess: (updated: RecipeOut) => void
  onRecipeRemoved: () => void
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

  const handleEdit = useCallback(async () => {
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
  }, [recipe, editing, lock, t, setThumbErrored])

  const exitEditing = useCallback(() => {
    keptDraftRef.current = null
    editingRef.current = false
    setEditing(false)
    lock.release()
  }, [lock])

  const leaveEditingForBackground = useCallback(() => {
    if (!editingRef.current) return
    const current = draftRef.current
    const editVersion = lock.expectedVersionRef.current
    if (current && editVersion !== null && JSON.stringify(current) !== savedSnapshotRef.current) {
      keptDraftRef.current = { draft: current, editVersion }
    }
    Keyboard.dismiss()
    editingRef.current = false
    setEditing(false)
    lock.release()
  }, [lock])

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'background') return
      backgroundedRef.current = true
      // A save in flight settles first; its failure path leaves editing for the background itself.
      if (savingRef.current) return
      leaveEditingForBackground()
    })
    return () => subscription.remove()
  }, [leaveEditingForBackground])

  const autoEditAppliedRef = useRef(false)
  useEffect(() => {
    if (autoEditParam === '1' && recipe && !autoEditAppliedRef.current) {
      autoEditAppliedRef.current = true
      void handleEdit()
    }
  }, [autoEditParam, recipe, handleEdit])

  const isDirty = useMemo(
    () => draft !== null && JSON.stringify(draft) !== savedSnapshotRef.current,
    [draft],
  )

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
    if (!draft || !recipe || saving || savingRef.current) return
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
      if (AppState.currentState === 'background') leaveEditingForBackground()
    }
  }, [draft, recipe, saving, api, recipeId, qc, lock, onSaveSuccess, exitEditing, handleSaveError, leaveEditingForBackground])

  return {
    editing,
    draft,
    setDraft,
    saving,
    isDirty,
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
    addIngredient,
    removeIngredient,
    setStep,
    addStep,
    removeStep,
    handlePickThumbnail,
    handleSaveEdit,
  }
}
