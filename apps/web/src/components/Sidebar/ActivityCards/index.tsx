import type { RecipeOut } from '@carrot/shared/types'
import ImportsCard, { type ImportActions } from './ImportsCard'
import TimersCard from './TimersCard'
import { useRemoveDeletedRecipeTimers } from './useRemoveDeletedRecipeTimers'

interface ActivityCardsProps {
  folded: boolean
  recipes: RecipeOut[]
  recipesLoading: boolean
  imports: ImportActions
  hideImports: boolean
}

const ActivityCards = ({
  folded,
  recipes,
  recipesLoading,
  imports,
  hideImports,
}: ActivityCardsProps) => {
  useRemoveDeletedRecipeTimers(recipes, recipesLoading)

  return (
    <>
      <TimersCard folded={folded} />
      {!hideImports && <ImportsCard folded={folded} {...imports} />}
    </>
  )
}

export default ActivityCards
