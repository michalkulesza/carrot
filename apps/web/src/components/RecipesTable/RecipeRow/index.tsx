import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { Clock } from 'react-feather'
import type { RecipeOut } from '@carrot/shared/types'
import Avatar from '../../Avatar'
import type { ContextMenuEntry } from '../../ContextMenu/types'
import { formatCookingTime } from '../../../utils/formatCookingTime'
import StarIcon from './StarIcon'
import ThumbCell from './ThumbCell'
import EmptyDash from '../EmptyDash'
import MacrosCell from './MacrosCell'
import RecipeTags from '../RecipeTags'
import RowMenu from '../RowMenu'
import SelectCheckbox from './SelectCheckbox'
import { useRowMenu } from '../useRowMenu'
import {
  DETAIL_COLUMNS,
  DETAIL_GRID_WIDTH_PX,
  PLAN_SLOT_CLASS,
  getDetailBlockClass,
  joinSubtitle,
} from '../helpers'
import { taxonomyEntries, taxonomyLabel } from '@carrot/shared/taxonomy'

interface RecipeRowProps {
  recipe: RecipeOut
  compact: boolean
  /** The recipe shown in the preview panel. */
  active: boolean
  menuItems: ContextMenuEntry[]
  /** Multi-select state for this row: `active` while any selection is going on. */
  selection?: RecipeSelectionProps
  onRowClick: () => void
  onPlan: () => void
  onToggleFavourite: () => void
}

export interface RecipeSelectionProps {
  active: boolean
  selected: boolean
  /** Toggles the row while selecting; outside selection mode it starts one with this row. */
  onToggle: () => void
}

const ROW_CLASS =
  'group relative flex h-[68px] cursor-pointer select-none items-center border-t border-line px-[18px] text-sm transition-[background-color,border-radius,box-shadow] motion-reduce:transition-none hover:bg-row-hover data-[menu-open=true]:bg-row-hover focus-visible:bg-row-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-action data-[selected=true]:bg-control data-[selected=true]:hover:bg-control data-[active=true]:bg-row-active data-[active=true]:shadow-[inset_0_0_0_1.5px_var(--color-row-active-ring)] data-[active=true]:hover:bg-row-active'
const COMPACT_ROW_CLASS = 'rounded-2xl border-transparent'
const PLAN_BUTTON_CLASS =
  'cursor-pointer rounded-lg bg-action px-2 py-1 text-xs font-bold text-action-foreground opacity-0 transition-[opacity,background-color] duration-150 motion-reduce:transition-none hover:bg-action-hover focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action group-hover:opacity-100 group-focus-within:opacity-100 group-data-[menu-open=true]:opacity-100'

const stopPropagation = (e: React.SyntheticEvent) => e.stopPropagation()

const RecipeRow = ({
  recipe,
  compact,
  active,
  menuItems,
  selection,
  onRowClick,
  onPlan,
  onToggleFavourite,
}: RecipeRowProps) => {
  const { t } = useTranslation()
  const { menu, toggleFromButton, openAtCursor, close } = useRowMenu()

  const selecting = selection?.active === true
  const selected = selection?.selected === true
  const onToggleSelection = selection?.onToggle

  // While selecting, clicking the row toggles it instead of opening the recipe.
  const handleRowClick = useCallback(() => {
    if (selecting && onToggleSelection) onToggleSelection()
    else onRowClick()
  }, [selecting, onToggleSelection, onRowClick])

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.target !== e.currentTarget) return
      if (e.key === 'Enter' || (selecting && e.key === ' ')) {
        e.preventDefault()
        handleRowClick()
      }
    },
    [selecting, handleRowClick]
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
  const subtitle = joinSubtitle([
    recipe.total_time_minutes != null &&
      formatCookingTime(recipe.total_time_minutes, t),
    recipe.kcal_per_serving != null &&
      `${recipe.kcal_per_serving} ${t('recipes.kcalUnit')}`,
    ...taxonomyEntries(recipe.taxonomy)
      .slice(0, 2)
      .map((entry) => taxonomyLabel(t, entry.group, entry.slug)),
  ])
  const favouriteClassName = `flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-action ${recipe.is_favourite ? 'text-action hover:text-action-hover' : 'text-ink-placeholder hover:bg-control hover:text-action focus-visible:text-action'}`
  const favouriteAriaLabel = recipe.is_favourite
    ? t('recipes.removeFromFavourites')
    : t('recipes.addToFavourites')

  return (
    <div
      tabIndex={0}
      className={compact ? `${ROW_CLASS} ${COMPACT_ROW_CLASS}` : ROW_CLASS}
      data-recipe-id={recipe.id}
      data-menu-open={menu ? 'true' : undefined}
      data-selected={selected ? 'true' : undefined}
      data-active={active ? 'true' : undefined}
      aria-current={active ? 'true' : undefined}
      aria-selected={selecting ? selected : undefined}
      onClick={handleRowClick}
      onKeyDown={handleKeyDown}
      onContextMenu={openAtCursor}
    >
      {selecting && onToggleSelection && (
        <SelectCheckbox
          checked={selected}
          title={recipe.title}
          onToggle={onToggleSelection}
          className="mr-3"
        />
      )}
      {!selecting && onToggleSelection && (
        <SelectCheckbox
          checked={false}
          title={recipe.title}
          onToggle={onToggleSelection}
          className="absolute left-[22px] top-[14px] z-[1] opacity-0 shadow-sm group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100"
        />
      )}
      <div className="flex min-w-0 flex-1 items-center gap-3.5">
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
          {compact ? (
            <p className="mt-[3px] truncate text-[12.5px] text-ink-secondary">
              {subtitle}
            </p>
          ) : (
            <RecipeTags taxonomy={recipe.taxonomy} />
          )}
        </div>
      </div>

      <div className={getDetailBlockClass(compact)} inert={compact}>
        <div
          className="grid shrink-0 items-center gap-3"
          style={{
            gridTemplateColumns: DETAIL_COLUMNS,
            width: DETAIL_GRID_WIDTH_PX,
          }}
        >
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
          <div className="tabular-nums text-ink-body">
            {recipe.servings ?? <EmptyDash />}
          </div>
          <div className="font-[650] tabular-nums text-ink">
            {recipe.kcal_per_serving ?? <EmptyDash />}
          </div>
          <MacrosCell
            protein={recipe.protein_per_serving}
            fat={recipe.fat_per_serving}
            carbs={recipe.carbs_per_serving}
          />
          <div>
            {authorName ? (
              <Avatar name={authorName} size="md" />
            ) : (
              <EmptyDash />
            )}
          </div>
        </div>
        <div className={PLAN_SLOT_CLASS} onClick={stopPropagation}>
          <button
            type="button"
            onClick={handlePlanClick}
            className={PLAN_BUTTON_CLASS}
          >
            {t('recipes.plan')}
          </button>
        </div>
      </div>

      <div
        className="ml-3 flex shrink-0 items-center"
        onClick={stopPropagation}
      >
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
