import { errorMessage } from '@carrot/shared/api/errorMessage'
import { useCallback, useRef, useState } from 'react'
import { Alert } from 'react-native'
import { useTranslation } from 'react-i18next'
import { useQueryClient } from '@tanstack/react-query'
import { useApiClient } from '@carrot/shared/api/context'
import { getConflictInfo } from '@carrot/shared/api/errors'
import type { HouseholdOut, RecipeOut } from '@carrot/shared/types'
import { getFullDeleteLabel } from '@carrot/shared/utils/recipeDeleteLabels'
import { menuIcons, ROW_MENU, useContextMenu, type ContextMenuAnchor, type ContextMenuItem } from '../../components/ContextMenu'
import { showRecipeLockedAlert } from '../RecipeDetailScreen/useRecipeEditLock'

export const useMyRecipeActions = (activeHousehold: HouseholdOut | null) => {
  const { t } = useTranslation()
  const api = useApiClient()
  const qc = useQueryClient()
  const { openMenu } = useContextMenu()
  const [busyIds, setBusyIds] = useState<ReadonlySet<string>>(new Set())
  const inFlightRef = useRef(new Set<string>())

  const removeFromCache = useCallback(
    (id: string) => {
      qc.setQueryData<RecipeOut[]>(['recipes', 'mine'], (old = []) => old.filter((recipe) => recipe.id !== id))
    },
    [qc],
  )

  const runExclusive = useCallback(
    async (recipe: RecipeOut, action: () => Promise<unknown>) => {
      if (inFlightRef.current.has(recipe.id)) return

      inFlightRef.current.add(recipe.id)
      setBusyIds(new Set(inFlightRef.current))

      try {
        await action()
        await qc.invalidateQueries({ queryKey: ['recipes', 'mine'] })
        removeFromCache(recipe.id)
      } catch (e) {
        const conflict = getConflictInfo(e)
        if (conflict?.code === 'recipe_locked') {
          showRecipeLockedAlert(t, conflict)
          return
        }
        Alert.alert(t('common.somethingWentWrong'), errorMessage(e, t, 'recipes.failedToDelete'))
      } finally {
        inFlightRef.current.delete(recipe.id)
        setBusyIds(new Set(inFlightRef.current))
      }
    },
    [qc, removeFromCache, t],
  )

  const confirmChoice = useCallback(
    (recipe: RecipeOut, label: string, action: () => Promise<unknown>) => {
      Alert.alert(t('recipes.deleteTitle'), t('recipes.deleteConfirm', { title: recipe.title }), [
        { text: t('common.cancel'), style: 'cancel' },
        { text: label, style: 'destructive', onPress: () => void runExclusive(recipe, action) },
      ])
    },
    [t, runExclusive],
  )

  const confirmDelete = useCallback(
    (recipe: RecipeOut, anchor: ContextMenuAnchor) => {
      const activeId = activeHousehold?.id
      const linkedToActiveHousehold = !!activeId && recipe.household_ids.includes(activeId)
      const items: ContextMenuItem[] = []

      if (linkedToActiveHousehold && activeHousehold) {
        const label = t('recipes.deleteFromHousehold', { name: activeHousehold.name })
        items.push({
          key: 'remove-from-household',
          label,
          icon: menuIcons.removePerson,
          destructive: true,
          onPress: () => confirmChoice(recipe, label, () => api.removeRecipeFromHousehold(recipe.id, activeHousehold.id)),
        })
      }
      const fullLabel = getFullDeleteLabel(t, linkedToActiveHousehold ? activeHousehold?.name : null)
      items.push({
        key: 'delete',
        label: fullLabel,
        icon: menuIcons.trash,
        destructive: true,
        onPress: () => confirmChoice(recipe, fullLabel, () => api.deleteRecipe(recipe.id)),
      })

      openMenu({ anchor, ...ROW_MENU, title: recipe.title, items })
    },
    [t, activeHousehold, api, confirmChoice, openMenu],
  )

  return { busyIds, confirmDelete }
}
