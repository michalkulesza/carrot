import type { RecipeOut } from '@carrot/shared/types'
import ImportsCard, { type ImportActions } from './ImportsCard'
import TimersCard from './TimersCard'
import { useRemoveDeletedRecipeTimers } from './useRemoveDeletedRecipeTimers'

interface ActivityCardsProps {
  folded: boolean
  recipes: RecipeOut[]
  recipesLoading: boolean
  imports: ImportActions
}

const ActivityCards = ({
  folded,
  recipes,
  recipesLoading,
  imports,
}: ActivityCardsProps) => {
  useRemoveDeletedRecipeTimers(recipes, recipesLoading)

  return (
    <>
      <TimersCard folded={folded} />
      <ImportsCard folded={folded} {...imports} />
    </>
  )
}

export default ActivityCards
