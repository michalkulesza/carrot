import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@heroui/react'
import type { RecipeOut, SaveComponent } from '@carrot/shared/types'
import { getConflictInfo } from '@carrot/shared/api/errors'
import { fetchRecipe, updateRecipe } from '../../api/client'
import { buildRecipeUpdateFromRecipe } from './helpers'

export const useRecipeNotes = (
  recipe: RecipeOut | null,
  onUpdated?: (recipe: RecipeOut) => void
) => {
  const { t } = useTranslation()
  const [localNotes, setLocalNotes] = useState(recipe?.notes ?? '')
  const [notesSaving, setNotesSaving] = useState(false)
  const savedNotesRef = useRef(recipe?.notes ?? '')
  const localNotesRef = useRef(localNotes)
  const baseRecipeRef = useRef(recipe)
  const inFlightRef = useRef(false)
  const queuedRef = useRef(false)
  const onUpdatedRef = useRef(onUpdated)

  useLayoutEffect(() => {
    localNotesRef.current = localNotes
    onUpdatedRef.current = onUpdated
  })
  useEffect(() => {
    baseRecipeRef.current = recipe
  }, [recipe])

  const resetNotes = (notes: string) => {
    setLocalNotes(notes)
    savedNotesRef.current = notes
  }

  // One save at a time: a save requested while another is running is queued
  // and re-reads the latest notes and recipe version once the first finishes.
  const handleNotesSave = async () => {
    if (inFlightRef.current) {
      queuedRef.current = true

      return
    }
    inFlightRef.current = true
    setNotesSaving(true)
    try {
      do {
        queuedRef.current = false
        const base = baseRecipeRef.current
        if (!base) return
        const trimmed = localNotesRef.current.trim()
        if (trimmed === savedNotesRef.current.trim()) continue
        const saveOn = (target: RecipeOut) =>
          updateRecipe(target.id, {
            ...buildRecipeUpdateFromRecipe(target, {
              components: target.components as SaveComponent[],
              notes: trimmed || null,
            }),
            expected_edit_version: target.edit_version,
          })
        try {
          let updated: RecipeOut
          try {
            updated = await saveOn(base)
          } catch (err) {
            if (getConflictInfo(err)?.code !== 'recipe_changed') throw err
            // Someone else changed the recipe: reload it and re-apply the
            // pending note on top, once. A second conflict is not retried.
            const latest = await fetchRecipe(base.id)
            baseRecipeRef.current = latest
            try {
              updated = await saveOn(latest)
            } catch (retryErr) {
              if (getConflictInfo(retryErr)?.code === 'recipe_changed')
                toast.danger(t('recipes.noteConflict'), { timeout: 5000 })
              else toast.danger(t('recipes.failedToSave'), { timeout: 4000 })

              return
            }
          }
          savedNotesRef.current = trimmed
          baseRecipeRef.current = updated
          onUpdatedRef.current?.(updated)
        } catch {
          toast.danger(t('recipes.failedToSave'), { timeout: 4000 })

          return
        }
      } while (queuedRef.current)
    } finally {
      inFlightRef.current = false
      queuedRef.current = false
      setNotesSaving(false)
    }
  }

  return { localNotes, setLocalNotes, notesSaving, resetNotes, handleNotesSave }
}
