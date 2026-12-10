import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { RecipeOut } from '@carrot/shared/types'
import type { SortDirection, SortKey } from '@carrot/shared/taxonomy'
import AssignToMealPlanModal from '../AssignToMealPlanModal'
import ColumnHeader from './ColumnHeader'
import RecipeRow from './RecipeRow'
import {
  COLUMN_SORT_KEYS,
  getColumnSortDirection,
  getTableColumns,
  getTableMinWidth,
  type SortableColumn,
} from './helpers'

interface RecipesTableProps {
  recipes: RecipeOut[]
  compact?: boolean
  sortKey: SortKey
  sortDir: SortDirection
  onSortChange: (key: SortKey) => void
  onRowClick: (recipe: RecipeOut) => void
  onView: (recipe: RecipeOut) => void
  onEdit: (recipe: RecipeOut) => void
  onDelete: (recipe: RecipeOut) => void
  onToggleFavourite: (recipe: RecipeOut) => void
}

// Renders recipes in the order given; sorting is the page's shared state (headers and the Sort & filter card).
const RecipesTable = ({
  recipes,
  compact = false,
  sortKey,
  sortDir,
  onSortChange,
  onRowClick,
  onView,
  onEdit,
  onDelete,
  onToggleFavourite,
}: RecipesTableProps) => {
  const { t } = useTranslation()
  const [plan, setPlan] = useState<{ recipeId: string; open: boolean }>({
    recipeId: '',
    open: false,
  })

  const handleClosePlan = useCallback(
    () => setPlan((prev) => ({ ...prev, open: false })),
    []
  )

  const cols = getTableColumns(compact)
  const tableContentStyle = { minWidth: getTableMinWidth(compact) }

  const renderSortable = (column: SortableColumn, label: string) => (
    <ColumnHeader
      label={label}
      sort={getColumnSortDirection(column, sortKey, sortDir)}
      onSort={() => onSortChange(COLUMN_SORT_KEYS[column])}
    />
  )

  return (
    <div className="mx-6 h-full min-h-0 min-w-0 flex-1 overflow-auto rounded-t-card bg-surface-raised text-ink">
      <div style={tableContentStyle}>
        <div
          className="sticky top-0 z-10 grid h-10 items-center gap-3 bg-surface-raised px-[18px]"
          style={{ gridTemplateColumns: cols }}
        >
          {renderSortable('recipe', t('recipes.colRecipe'))}
          {renderSortable('time', t('recipes.totalTime'))}
          {!compact && <ColumnHeader label={t('recipes.serves')} />}
          {renderSortable('kcal', t('recipes.colKcal'))}
          {!compact && (
            <ColumnHeader label={t('recipes.colMacrosPerServing')} />
          )}
          {!compact && <ColumnHeader label={t('recipes.colBy')} />}
          <div />
        </div>

        {recipes.map((recipe) => (
          <RecipeRow
            key={recipe.id}
            recipe={recipe}
            compact={compact}
            cols={cols}
            onRowClick={() => onRowClick(recipe)}
            onView={() => onView(recipe)}
            onEdit={() => onEdit(recipe)}
            onDelete={() => onDelete(recipe)}
            onPlan={() => setPlan({ recipeId: recipe.id, open: true })}
            onToggleFavourite={() => onToggleFavourite(recipe)}
          />
        ))}
      </div>

      <AssignToMealPlanModal
        isOpen={plan.open}
        onClose={handleClosePlan}
        recipeId={plan.recipeId}
      />
    </div>
  )
}

export default RecipesTable
