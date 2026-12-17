import { useCallback, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, toast } from '@heroui/react'
import type { HouseholdOut, RecipeOut } from '@carrot/shared/types'
import { deleteRecipe, removeRecipeFromHousehold } from '../../api/client'
import HouseholdAvatarIndicators from '../../components/HouseholdAvatarIndicators'
import { proxyUrl } from '../../utils/imageUtils'
import NetworkImage from '../../components/NetworkImage'
import MyRecipeRowMenu from './MyRecipeRowMenu'

interface MyRecipeRowProps {
  recipe: RecipeOut
  households: HouseholdOut[]
  activeHouseholdId: string | null
  onView: (id: string) => void
  onDeleted: (id: string) => void
}

const MyRecipeRow = ({
  recipe,
  households,
  activeHouseholdId,
  onView,
  onDeleted,
}: MyRecipeRowProps) => {
  const { t } = useTranslation()
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)
  const linkedToActiveHousehold =
    !!activeHouseholdId && recipe.household_ids.includes(activeHouseholdId)
  const activeHousehold = households.find((h) => h.id === activeHouseholdId)

  const handleRemoveFromHousehold = useCallback(async () => {
    if (!activeHouseholdId || busyRef.current) return

    busyRef.current = true
    setBusy(true)
    try {
      await removeRecipeFromHousehold(recipe.id, activeHouseholdId)
      toast.danger(t('recipes.recipeDeleted'), { timeout: 3000 })
      onDeleted(recipe.id)
    } catch (e) {
      toast.danger(
        e instanceof Error ? e.message : t('recipes.failedToDelete'),
        {
          timeout: 3000,
        }
      )
      busyRef.current = false
      setBusy(false)
    }
  }, [recipe.id, activeHouseholdId, onDeleted, t])

  const handleDeleteEverywhere = useCallback(async () => {
    if (busyRef.current) return

    busyRef.current = true
    setBusy(true)
    try {
      await deleteRecipe(recipe.id)
      toast.danger(t('recipes.recipeDeleted'), { timeout: 3000 })
      onDeleted(recipe.id)
    } catch (e) {
      toast.danger(
        e instanceof Error ? e.message : t('recipes.failedToDelete'),
        {
          timeout: 3000,
        }
      )
      busyRef.current = false
      setBusy(false)
    }
  }, [recipe.id, onDeleted, t])

  const handleView = useCallback(() => onView(recipe.id), [onView, recipe.id])

  return (
    <li className="rounded-xl border border-line bg-surface-raised p-3 flex flex-col gap-2">
      <div className="flex items-center gap-3">
        {recipe.thumbnail_url && (
          <NetworkImage
            src={proxyUrl(recipe.thumbnail_url)!}
            size="thumb"
            alt=""
            className="w-10 h-10 rounded-lg shrink-0 object-cover"
          />
        )}
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium truncate">{recipe.title}</p>
          <HouseholdAvatarIndicators
            recipe={recipe}
            size="sm"
            className="mt-1"
          />
        </div>
        <Button
          size="sm"
          variant="secondary"
          onPress={handleView}
          aria-label={`${t('common.view')}: ${recipe.title}`}
        >
          {t('common.view')}
        </Button>
        <MyRecipeRowMenu
          busy={busy}
          recipeTitle={recipe.title}
          showDeleteFromHousehold={linkedToActiveHousehold && !!activeHousehold}
          householdName={activeHousehold?.name}
          onDeleteFromHousehold={handleRemoveFromHousehold}
          onDeleteEverywhere={handleDeleteEverywhere}
        />
      </div>
    </li>
  )
}

export default MyRecipeRow
