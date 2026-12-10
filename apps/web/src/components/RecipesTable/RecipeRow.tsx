import { useCallback, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Clock } from 'react-feather'
import type { RecipeOut } from '@carrot/shared/types'
import Avatar from '../Avatar'
import { formatCookingTime } from '../../utils/formatCookingTime'
import StarIcon from './StarIcon'
import ThumbCell from './ThumbCell'
import EmptyDash from './EmptyDash'
import MacrosCell from './MacrosCell'
import RecipeTags from './RecipeTags'
import RowMenu from './RowMenu'
import { buildRowMenuItems } from './rowMenuItems'
import { useRowMenu } from './useRowMenu'

interface RecipeRowProps {
  recipe: RecipeOut
  compact: boolean
  cols: string
  onRowClick: () => void
  onView: () => void
  onEdit: () => void
  onDelete: () => void
  onPlan: () => void
  onToggleFavourite: () => void
}

const ROW_CLASS =
  'group grid h-[68px] cursor-pointer select-none items-center gap-3 border-t border-line px-[18px] text-sm transition-colors motion-reduce:transition-none hover:bg-row-hover data-[menu-open=true]:bg-row-hover focus-visible:bg-row-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-action'
const PLAN_BUTTON_CLASS =
  'cursor-pointer rounded-lg bg-action px-2 py-1 text-xs font-bold text-action-foreground opacity-0 transition-[opacity,background-color] duration-150 motion-reduce:transition-none hover:bg-action-hover focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action group-hover:opacity-100 group-focus-within:opacity-100 group-data-[menu-open=true]:opacity-100'

const stopPropagation = (e: React.SyntheticEvent) => e.stopPropagation()

const RecipeRow = ({
  recipe,
  compact,
  cols,
  onRowClick,
  onView,
  onEdit,
  onDelete,
  onPlan,
  onToggleFavourite,
}: RecipeRowProps) => {
  const { t } = useTranslation()
  const { menu, toggleFromButton, openAtCursor, close } = useRowMenu()

  const menuItems = useMemo(
    () => buildRowMenuItems(t, { onView, onEdit, onDelete }),
    [t, onView, onEdit, onDelete]
  )

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter' && e.target === e.currentTarget) onRowClick()
    },
    [onRowClick]
  )

  const handleFavouriteClick = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation()
      onToggleFavourite()
    },
    [onToggleFavourite]
  )

  const handlePlanClick = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation()
      onPlan()
    },
    [onPlan]
  )

  const authorName = recipe.added_by ?? recipe.creator_handle
  const favouriteClassName = `flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-action ${recipe.is_favourite ? 'text-action hover:text-action-hover' : 'text-ink-placeholder hover:bg-control hover:text-action focus-visible:text-action'}`
  const favouriteAriaLabel = recipe.is_favourite
    ? t('recipes.removeFromFavourites')
    : t('recipes.addToFavourites')

  return (
    <div
      tabIndex={0}
      style={{ gridTemplateColumns: cols }}
      className={ROW_CLASS}
      data-menu-open={menu ? 'true' : undefined}
      onClick={onRowClick}
      onKeyDown={handleKeyDown}
      onContextMenu={openAtCursor}
    >
      <div className="flex min-w-0 items-center gap-3.5">
        <ThumbCell url={recipe.thumbnail_url} title={recipe.title} />
        <div className="min-w-0">
          <div className="flex min-w-0 items-center gap-1">
            <p className="truncate text-[15px] font-bold leading-snug">
              {recipe.title}
            </p>
            <button
              type="button"
              onClick={handleFavouriteClick}
              className={favouriteClassName}
              aria-label={favouriteAriaLabel}
              aria-pressed={recipe.is_favourite}
            >
              <StarIcon filled={recipe.is_favourite} />
            </button>
          </div>
          <RecipeTags taxonomy={recipe.taxonomy} />
        </div>
      </div>

      <div className="flex items-center gap-[5px] tabular-nums text-ink-body">
        {recipe.total_time_minutes != null ? (
          <>
            <Clock
              size={14}
              className="shrink-0 text-ink-secondary"
              aria-hidden="true"
            />
            {formatCookingTime(recipe.total_time_minutes, t)}
          </>
        ) : (
          <EmptyDash />
        )}
      </div>

      {!compact && (
        <div className="tabular-nums text-ink-body">
          {recipe.servings ?? <EmptyDash />}
        </div>
      )}

      <div className="font-[650] tabular-nums text-ink">
        {recipe.kcal_per_serving ?? <EmptyDash />}
      </div>

      {!compact && (
        <MacrosCell
          protein={recipe.protein_per_serving}
          fat={recipe.fat_per_serving}
          carbs={recipe.carbs_per_serving}
        />
      )}

      {!compact && (
        <div>
          {authorName ? <Avatar name={authorName} size="md" /> : <EmptyDash />}
        </div>
      )}

      <div
        className="flex items-center justify-end gap-1"
        onClick={stopPropagation}
      >
        {!compact && (
          <button
            type="button"
            onClick={handlePlanClick}
            className={PLAN_BUTTON_CLASS}
          >
            {t('recipes.plan')}
          </button>
        )}
        <RowMenu
          items={menuItems}
          menu={menu}
          onToggle={toggleFromButton}
          onClose={close}
        />
      </div>
    </div>
  )
}

export default RecipeRow
