import { useTranslation } from 'react-i18next'
import type { RecipeOut } from '@carrot/shared/types'
import type { SortDirection, SortKey } from '@carrot/shared/taxonomy'
import type { ContextMenuEntry } from '../ContextMenu/types'
import ColumnHeader from './ColumnHeader'
import RecipeRow from './RecipeRow'
import {
  COLUMN_SORT_KEYS,
  DETAIL_COLUMNS,
  DETAIL_GRID_WIDTH_PX,
  FULL_LIST_MIN_WIDTH_CLASS,
  PLAN_SLOT_CLASS,
  getColumnSortDirection,
  getDetailBlockClass,
  type SortableColumn,
} from './helpers'

export interface RecipesTableSelection {
  isSelecting: boolean
  selectedIds: ReadonlySet<string>
  /** Starts selection with the recipe, or toggles it while selecting. */
  onToggle: (recipe: RecipeOut) => void
}

interface RecipesTableProps {
  recipes: RecipeOut[]
  /** The narrow list shown beside the preview; the page flips it to the target state when the width animation starts. */
  compact?: boolean
  /** True while the list's width animates, so the full list never shows a sideways scrollbar mid-way. */
  animating?: boolean
  /** Recipe open in the preview panel; its row is highlighted. */
  activeRecipeId?: string | null
  sortKey: SortKey
  sortDir: SortDirection
  onSortChange: (key: SortKey) => void
  onRowClick: (recipe: RecipeOut) => void
  onPlan: (recipe: RecipeOut) => void
  /** The M1 row menu for a recipe (see `useRecipeActions().buildMenuItems`). */
  getMenuItems: (recipe: RecipeOut) => ContextMenuEntry[]
  /** Multi-select (M2); omit to disable. */
  selection?: RecipesTableSelection
  onToggleFavourite: (recipe: RecipeOut) => void
}

// Renders recipes in the order given; sorting is the page's shared state (headers and the Sort & filter card).
const RecipesTable = ({
  recipes,
  compact = false,
  animating = false,
  activeRecipeId = null,
  sortKey,
  sortDir,
  onSortChange,
  onRowClick,
  onPlan,
  getMenuItems,
  selection,
  onToggleFavourite,
}: RecipesTableProps) => {
  const { t } = useTranslation()
  const selecting = selection?.isSelecting === true

  const lockWidth = compact || animating
  const renderSortable = (column: SortableColumn, label: string) => (
    <ColumnHeader
      label={label}
      sort={getColumnSortDirection(column, sortKey, sortDir)}
      onSort={() => onSortChange(COLUMN_SORT_KEYS[column])}
    />
  )

  return (
    <div
      className={`mx-6 h-full min-h-0 min-w-0 flex-1 overflow-y-auto rounded-t-card bg-surface-raised text-ink scroll-pb-24 ${lockWidth ? 'overflow-x-hidden' : 'overflow-x-auto'}`}
    >
      <div
        role="table"
        aria-label={t('nav.recipes')}
        aria-rowcount={recipes.length + 1}
        className={lockWidth ? undefined : FULL_LIST_MIN_WIDTH_CLASS}
      >
        <div
          role="rowgroup"
          className="sticky top-0 z-raised bg-surface-raised"
        >
          <div role="row" className="flex h-10 items-center px-4.5">
            {selecting && (
              <div role="columnheader" className="mr-3 w-6 shrink-0">
                <span className="sr-only">{t('recipes.select')}</span>
              </div>
            )}
            <div role="presentation" className="min-w-0 flex-1">
              {renderSortable('recipe', t('recipes.colRecipe'))}
            </div>
            <div
              role="presentation"
              className={getDetailBlockClass(compact)}
              inert={compact}
            >
              <div
                role="presentation"
                className="grid shrink-0 items-center gap-3"
                style={{
                  gridTemplateColumns: DETAIL_COLUMNS,
                  width: DETAIL_GRID_WIDTH_PX,
                }}
              >
                {renderSortable('time', t('recipes.totalTime'))}
                <ColumnHeader label={t('recipes.serves')} />
                {renderSortable('kcal', t('recipes.colKcal'))}
                <ColumnHeader label={t('recipes.colMacrosPerServing')} />
                <ColumnHeader label={t('recipes.colBy')} />
              </div>
              <div role="columnheader" className={PLAN_SLOT_CLASS}>
                <span className="sr-only">{t('recipes.plan')}</span>
              </div>
            </div>
            <div role="columnheader" className="ml-3 w-7.5 shrink-0">
              <span className="sr-only">{t('recipes.rowActions')}</span>
            </div>
          </div>
        </div>

        <div role="rowgroup">
          {recipes.map((recipe) => (
            <RecipeRow
              key={recipe.id}
              recipe={recipe}
              compact={compact}
              active={recipe.id === activeRecipeId}
              menuItems={getMenuItems(recipe)}
              selection={
                selection && {
                  active: selecting,
                  selected: selection.selectedIds.has(recipe.id),
                  onToggle: () => selection.onToggle(recipe),
                }
              }
              onRowClick={() => onRowClick(recipe)}
              onPlan={() => onPlan(recipe)}
              onToggleFavourite={() => onToggleFavourite(recipe)}
            />
          ))}
        </div>
      </div>
    </div>
  )
}

export default RecipesTable
