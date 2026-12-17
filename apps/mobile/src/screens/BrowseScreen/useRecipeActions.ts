import { errorMessage } from '@carrot/shared/api/errorMessage'
import { useCallback, useRef } from 'react'
import { Alert } from 'react-native'
import { useTranslation } from 'react-i18next'
import * as Haptics from 'expo-haptics'
import { useRouter } from 'expo-router'
import { useQueryClient } from '@tanstack/react-query'
import { useApiClient } from '@carrot/shared/api/context'
import { getConflictInfo } from '@carrot/shared/api/errors'
import type { RecipeOut } from '@carrot/shared/types'
import { getFullDeleteLabel } from '@carrot/shared/utils/recipeDeleteLabels'
import { menuIcons, ROW_MENU, useContextMenu, type ContextMenuAnchor, type ContextMenuItem } from '../../components/ContextMenu'
import { useAuth } from '../../context/AuthContext'
import { useHousehold } from '../../context/HouseholdContext'
import { showRecipeLockedAlert } from '../RecipeDetailScreen/useRecipeEditLock'
import { TOGGLE_HOUSEHOLD_PREFIX } from '../RecipeDetailScreen/useRecipeDetailHeader'

export const useRecipeActions = (
  getRecipe: (id: string) => RecipeOut | undefined,
  toggleFavourite: (id: string) => Promise<unknown>,
) => {
  const { t } = useTranslation()
  const router = useRouter()
  const api = useApiClient()
  const qc = useQueryClient()
  const { user } = useAuth()
  const { openMenu } = useContextMenu()
  const { households, activeHouseholdId, activeHousehold } = useHousehold()
  const pendingFavourites = useRef(new Set<string>())

  const removeFromCache = useCallback(
    async (recipeId: string) => {
      qc.setQueryData<RecipeOut[]>(['recipes'], (old) => old?.filter((r) => r.id !== recipeId) ?? [])
      await qc.invalidateQueries({ queryKey: ['recipes'] })
    },
    [qc],
  )

  const handleConfirmDelete = useCallback(
    async (recipe: RecipeOut) => {
      try {
        await api.deleteRecipe(recipe.id)
        await removeFromCache(recipe.id)
      } catch (error) {
        const conflict = getConflictInfo(error)
        if (conflict?.code === 'recipe_locked') {
          showRecipeLockedAlert(t, conflict)
          return
        }
        Alert.alert(t('recipes.failedToDelete'))
      }
    },
    [api, removeFromCache, t],
  )

  const handleConfirmRemoveFromHousehold = useCallback(
    async (recipe: RecipeOut) => {
      if (!activeHouseholdId) return
      try {
        await api.removeRecipeFromHousehold(recipe.id, activeHouseholdId)
        await removeFromCache(recipe.id)
      } catch {
        Alert.alert(t('recipes.failedToDelete'))
      }
    },
    [api, removeFromCache, activeHouseholdId, t],
  )

  const handleDelete = useCallback(
    (recipe: RecipeOut) => {
      const isAuthor = recipe.author_id === user?.id
      const linkedToActiveHousehold = !!activeHouseholdId && recipe.household_ids.includes(activeHouseholdId)

      const buttons: Parameters<typeof Alert.alert>[2] = [{ text: t('common.cancel'), style: 'cancel' }]
      if (linkedToActiveHousehold && activeHousehold) {
        buttons.push({
          text: t('recipes.deleteFromHousehold', { name: activeHousehold.name }),
          style: 'destructive',
          onPress: () => handleConfirmRemoveFromHousehold(recipe),
        })
      }
      if (isAuthor) {
        buttons.push({
          text: getFullDeleteLabel(t, linkedToActiveHousehold ? activeHousehold?.name : null),
          style: 'destructive',
          onPress: () => handleConfirmDelete(recipe),
        })
      }

      Alert.alert(t('recipes.deleteTitle'), t('recipes.deleteConfirm', { title: recipe.title }), buttons)
    },
    [handleConfirmDelete, handleConfirmRemoveFromHousehold, user, activeHouseholdId, activeHousehold, t],
  )

  const handleToggleFavourite = useCallback(
    async (recipeId: string) => {
      const recipe = getRecipe(recipeId)
      if (!recipe || pendingFavourites.current.has(recipeId)) return

      pendingFavourites.current.add(recipeId)
      try {
        await toggleFavourite(recipeId)
      } catch {
        // the shared mutation rolls the cached value back
      } finally {
        pendingFavourites.current.delete(recipeId)
      }
    },
    [getRecipe, toggleFavourite],
  )

  const handleShareAction = useCallback(
    async (item: RecipeOut, shareId: string) => {
      const householdId = shareId.slice(TOGGLE_HOUSEHOLD_PREFIX.length)
      try {
        if (item.household_ids.includes(householdId)) {
          await api.removeRecipeFromHousehold(item.id, householdId)
        } else {
          await api.setRecipeHouseholds(item.id, [...item.household_ids, householdId])
        }
        await qc.invalidateQueries({ queryKey: ['recipes'] })
      } catch (err) {
        Alert.alert(t('common.somethingWentWrong'), errorMessage(err, t, 'addRecipe.failedToAdd'))
      }
    },
    [api, qc, t],
  )

  const handleRecipeLongPress = useCallback(
    (recipeId: string, anchor: ContextMenuAnchor) => {
      const item = getRecipe(recipeId)
      if (!item) return

      const toggleHousehold = (householdId: string) => () =>
        void handleShareAction(item, `${TOGGLE_HOUSEHOLD_PREFIX}${householdId}`)
      const householdItems: ContextMenuItem[] = []
      if (households.length === 1) {
        const [household] = households
        const linked = item.household_ids.includes(household.id)
        householdItems.push({
          key: 'household',
          label: linked
            ? t('recipes.deleteFromHousehold', { name: household.name })
            : `${t('recipes.addToHousehold')}: ${household.name}`,
          icon: menuIcons.group,
          onPress: toggleHousehold(household.id),
        })
      } else if (households.length > 1) {
        const linkedCount = households.filter((h) => item.household_ids.includes(h.id)).length
        householdItems.push({
          key: 'households',
          label: t('settings.households'),
          icon: menuIcons.group,
          value: String(linkedCount),
          submenu: {
            title: t('settings.households'),
            items: households.map((h) => ({
              key: h.id,
              label: h.name,
              dotColor: h.color,
              checked: item.household_ids.includes(h.id),
              onPress: toggleHousehold(h.id),
            })),
          },
        })
      }

      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)
      openMenu({
        anchor,
        ...ROW_MENU,
        title: item.title,
        items: [
          {
            key: 'favourite',
            label: item.is_favourite ? t('recipes.removeFromFavourites') : t('recipes.addToFavourites'),
            icon: item.is_favourite ? menuIcons.starFilled : menuIcons.star,
            onPress: () => void handleToggleFavourite(item.id),
          },
          {
            key: 'edit',
            label: t('common.edit'),
            icon: menuIcons.edit,
            onPress: () => router.push({ pathname: '/recipe/[id]', params: { id: item.id, edit: '1' } }),
          },
          ...householdItems,
          {
            key: 'delete',
            label: t('common.delete'),
            icon: menuIcons.trash,
            destructive: true,
            onPress: () => handleDelete(item),
          },
        ],
      })
    },
    [getRecipe, households, handleToggleFavourite, router, handleDelete, handleShareAction, openMenu, t],
  )

  return { handleRecipeLongPress, handleToggleFavourite }
}
