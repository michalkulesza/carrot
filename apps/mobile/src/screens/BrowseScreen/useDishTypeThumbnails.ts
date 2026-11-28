import { useCallback, useRef, useState } from 'react'
import { Alert } from 'react-native'
import { useTranslation } from 'react-i18next'
import { analytics } from '@carrot/shared/analytics'
import { useDishTypeTileOverrides } from '@carrot/shared/hooks/usePreferences'
import type { DishType } from '@carrot/shared/taxonomy'
import { errorHaptic, lightHaptic } from '../../components/ui/haptics'

export const useDishTypeThumbnails = () => {
  const { t } = useTranslation()
  const { overrides, setOverride } = useDishTypeTileOverrides()
  const [pickerDishType, setPickerDishType] = useState<DishType | null>(null)
  const savingRef = useRef(false)

  const save = useCallback(
    async (dishType: DishType, recipeId: string) => {
      if (savingRef.current) return

      savingRef.current = true
      try {
        await setOverride({ dishType, recipeId })
        analytics.track('dish_type_thumbnail_changed', { dish_type: dishType })
      } catch {
        errorHaptic()
        Alert.alert(t('browse.thumbnailSaveFailed'))
      } finally {
        savingRef.current = false
      }
    },
    [setOverride, t],
  )

  const handleChangeThumbnail = useCallback((dishType: DishType) => setPickerDishType(dishType), [])
  const handleDismissPicker = useCallback(() => setPickerDishType(null), [])

  const handleSelectRecipe = useCallback(
    (dishType: DishType, recipeId: string) => {
      lightHaptic()
      setPickerDishType(null)
      void save(dishType, recipeId)
    },
    [save],
  )

  return {
    overrides,
    pickerDishType,
    handleChangeThumbnail,
    handleDismissPicker,
    handleSelectRecipe,
  }
}
