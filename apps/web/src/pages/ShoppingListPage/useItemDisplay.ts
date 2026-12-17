import { useTranslation } from 'react-i18next'
import type { ShoppingListItem } from '@carrot/shared/types'
import {
  displayIngredientWithLocalizedUnit,
  getIngredientQuantityCount,
} from '@carrot/shared/utils/ingredientUtils'
import { formatIngredientParts } from '../../utils/ingredientDisplay'
import { parseItemQuantity } from './itemQuantity'

export const useItemDisplay = (item: ShoppingListItem) => {
  const { t } = useTranslation()
  const translateUnit = (unit: string, qty: string) =>
    t(`units.${unit.toLowerCase()}`, {
      count:
        ['cl', 'piece', 'sprig', 'leaf', 'sheet'].includes(unit) && qty
          ? getIngredientQuantityCount(qty)
          : 1,
      defaultValue: unit,
    })
  const displayText = displayIngredientWithLocalizedUnit(
    item.text,
    translateUnit
  )
  const { amount, name } = formatIngredientParts(
    item.text,
    translateUnit,
    parseItemQuantity
  )

  return { displayText, amount, name: amount ? name : displayText }
}
