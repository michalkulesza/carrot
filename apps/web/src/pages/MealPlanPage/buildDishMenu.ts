import type { TFunction } from 'i18next'
import type { MealPlanEntry } from '@carrot/shared/types'
import type { ContextMenuEntry } from '../../components/ContextMenu/types'
import type { DishActions } from './dishActions'

const ICON_BOOK =
  'M4 19.5A2.5 2.5 0 0 1 6.5 17H20M4 19.5A2.5 2.5 0 0 0 6.5 22H20V2H6.5A2.5 2.5 0 0 0 4 4.5v15z'
const ICON_PLAY = 'M6 4l14 8-14 8z'
const ICON_CALENDAR =
  'M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z'
const ICON_SWAP = 'M17 3l4 4-4 4M21 7H8M7 21l-4-4 4-4M3 17h13'
const ICON_BAG = 'M3 4h2l2.4 11h10.2L20 8H6.2M9 20h.01M17 20h.01'
const ICON_REMOVE = 'M18 6 6 18M6 6l12 12'

/** The dish menu: recipe-only rows are left out for quick meals. */
export const buildDishMenu = (
  entry: MealPlanEntry,
  t: TFunction,
  actions: DishActions,
  onAddToList: () => void
): ContextMenuEntry[] => {
  const isRecipe = entry.recipe !== null

  return [
    ...(isRecipe
      ? ([
          {
            id: 'view',
            label: t('mealPlan.viewRecipe'),
            iconPath: ICON_BOOK,
            onSelect: () => actions.onView(entry),
          },
          {
            id: 'cook',
            label: t('mealPlan.startCooking'),
            iconPath: ICON_PLAY,
            onSelect: () => actions.onCook(entry),
          },
          { id: 'sep-recipe', separator: true },
        ] satisfies ContextMenuEntry[])
      : []),
    {
      id: 'next-day',
      label: t('mealPlan.moveToNextDay'),
      iconPath: ICON_CALENDAR,
      onSelect: () => actions.onMoveToNextDay(entry),
    },
    {
      id: 'swap',
      label: t('mealPlan.swapDish'),
      iconPath: ICON_SWAP,
      onSelect: () => actions.onSwap(entry),
    },
    ...(isRecipe
      ? ([
          {
            id: 'add-to-list',
            label: t('mealPlan.addToShoppingList'),
            iconPath: ICON_BAG,
            onSelect: onAddToList,
          },
        ] satisfies ContextMenuEntry[])
      : []),
    { id: 'sep-remove', separator: true },
    {
      id: 'remove',
      label: t('mealPlan.removeFromPlan'),
      iconPath: ICON_REMOVE,
      destructive: true,
      onSelect: () => actions.onRemove(entry),
    },
  ]
}
