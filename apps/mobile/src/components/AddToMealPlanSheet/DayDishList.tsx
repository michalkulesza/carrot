import { memo } from 'react'
import type { MealPlanEntry } from '@carrot/shared/types'
import DayDishLine from './DayDishLine'
import FreeSlot from './FreeSlot'
import { getDishLineKey } from './helpers'

interface DayDishListProps {
  entries: MealPlanEntry[]
  recipeId: string
  isRecipeAdded: boolean
  selected: boolean
}

const DayDishList = ({ entries, recipeId, isRecipeAdded, selected }: DayDishListProps) => {
  if (entries.length === 0) return <FreeSlot selected={selected} />

  return entries.map((entry) => {
    const isCurrent = entry.recipe?.id === recipeId

    return <DayDishLine key={getDishLineKey(entry)} entry={entry} isCurrent={isCurrent} isAdded={isCurrent && isRecipeAdded} />
  })
}

export default memo(DayDishList)
