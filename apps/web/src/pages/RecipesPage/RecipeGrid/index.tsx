import type { RecipeOut } from '@carrot/shared/types'
import type { ContextMenuEntry } from '../../../components/ContextMenu/types'
import RecipeGridCard from './RecipeGridCard'
import { GRID_CLASS } from './helpers'

interface RecipeGridSelection {
  isSelecting: boolean
  selectedIds: ReadonlySet<string>
  onToggle: (id: string) => void
}

interface RecipeGridProps {
  recipes: RecipeOut[]
  getMenuItems: (recipe: RecipeOut) => ContextMenuEntry[]
  onOpen: (recipe: RecipeOut) => void
  onToggleFavourite: (recipe: RecipeOut) => void
  onToggleTag?: (tag: string) => void
  selection?: RecipeGridSelection
  activeRecipeId?: string | null
}

const noop = () => {}

// Desktop grid view (G1). Phone widths keep the RecipeCard list.
const RecipeGrid = ({
  recipes,
  getMenuItems,
  onOpen,
  onToggleFavourite,
  selection,
  activeRecipeId = null,
}: RecipeGridProps) => (
  <div className={GRID_CLASS}>
    {recipes.map((recipe) => (
      <RecipeGridCard
        key={recipe.id}
        recipe={recipe}
        getMenuItems={getMenuItems}
        onOpen={onOpen}
        onToggleFavourite={onToggleFavourite}
        isSelecting={selection?.isSelecting ?? false}
        isSelected={selection?.selectedIds.has(recipe.id) ?? false}
        isActive={recipe.id === activeRecipeId}
        onToggleSelected={selection?.onToggle ?? noop}
      />
    ))}
  </div>
)

export default RecipeGrid
