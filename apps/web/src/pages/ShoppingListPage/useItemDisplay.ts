import { useTranslation } from 'react-i18next'
import type { ShoppingListItem } from '@carrot/shared/types'
import { displayIngredientWithLocalizedUnit } from '@carrot/shared/utils/ingredientUtils'
import { translateUnit } from '@carrot/shared/utils/translateUnit'
import { formatIngredientParts } from '../../utils/ingredientDisplay'
import { parseItemQuantity } from './itemQuantity'

export const useItemDisplay = (item: ShoppingListItem) => {
  const { t } = useTranslation()
  const unitLabel = (unit: string, qty: string) => translateUnit(t, unit, qty)
  const displayText = displayIngredientWithLocalizedUnit(item.text, unitLabel)
  const { amount, name } = formatIngredientParts(
    item.text,
    unitLabel,
    parseItemQuantity
  )

  return { displayText, amount, name: amount ? name : displayText }
}
