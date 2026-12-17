import { memo, useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { Clock } from 'react-feather'
import type { RecipeOut } from '@carrot/shared/types'
import Avatar from '../../Avatar'
import type { ContextMenuEntry } from '../../ContextMenu/types'
import { formatCookingTime } from '../../../utils/formatCookingTime'
import { FOCUS_RING } from '../../../utils/focusRing'
import StarIcon from './StarIcon'
import ThumbCell from './ThumbCell'
import EmptyDash from '../EmptyDash'
import MacrosCell from './MacrosCell'
import RecipeTags from '../RecipeTags'
import RowMenu from '../RowMenu'
import SelectCheckbox from './SelectCheckbox'
import { useRowMenu } from '../useRowMenu'
import {
  LONG_PRESS_TARGET_CLASS,
  useLongPress,
} from '../../../hooks/useLongPress'
import {
  ABOVE_HIT_AREA,
  DETAIL_COLUMNS,
  DETAIL_GRID_WIDTH_PX,
  PLAN_SLOT_CLASS,
  SHOW_ON_TOUCH,
  STRETCHED_HIT_AREA,
  getDetailBlockClass,
  joinSubtitle,
} from '../helpers'
import { taxonomyEntries, taxonomyLabel } from '@carrot/shared/taxonomy'

interface RecipeRowProps {
  recipe: RecipeOut
  compact: boolean
  /** The recipe shown in the preview panel. */
  active: boolean
  /** Built only while this row's menu is open, so rows stay cheap and their props stable. */
  getMenuItems: (recipe: RecipeOut) => ContextMenuEntry[]
  /** True while any selection is going on. */
  selecting: boolean
  selected: boolean
  /** Toggles the row while selecting; outside selection mode it starts one with this row. Omit to disable multi-select. */
  onToggleSelection?: (recipe: RecipeOut) => void
  onRowClick: (recipe: RecipeOut) => void
  onPlan: (recipe: RecipeOut) => void
  onToggleFavourite: (recipe: RecipeOut) => void
}

const NO_MENU_ITEMS: ContextMenuEntry[] = []

const ROW_CLASS =
  'group relative flex h-17 cursor-pointer select-none items-center border-t border-line px-4.5 text-sm transition-[background-color,border-radius,box-shadow] motion-reduce:transition-none hover:bg-row-hover data-[menu-open=true]:bg-row-hover has-[[data-primary-action]:focus-visible]:bg-row-hover has-[[data-primary-action]:focus-visible]:outline-2 has-[[data-primary-action]:focus-visible]:-outline-offset-2 has-[[data-primary-action]:focus-visible]:outline-action data-[selected=true]:bg-control data-[selected=true]:hover:bg-control data-[active=true]:bg-row-active data-[active=true]:shadow-[inset_0_0_0_1.5px_var(--color-row-active-ring)] data-[active=true]:hover:bg-row-active'
const COMPACT_ROW_CLASS = 'rounded-2xl border-transparent'
const PLAN_BUTTON_CLASS = `${ABOVE_HIT_AREA} min-h-6 cursor-pointer rounded-lg bg-action px-2 py-1 text-xs font-bold text-action-foreground opacity-0 transition-[opacity,background-color] duration-150 motion-reduce:transition-none hover:bg-action-hover focus-visible:opacity-100 group-hover:opacity-100 group-focus-within:opacity-100 group-data-[menu-open=true]:opacity-100 ${SHOW_ON_TOUCH} ${FOCUS_RING}`

const RecipeRow = ({
  recipe,
  compact,
  active,
  getMenuItems,
  selecting,
  selected,
  onToggleSelection,
  onRowClick,
  onPlan,
  onToggleFavourite,
}: RecipeRowProps) => {
  const { t } = useTranslation()
  const { menu, toggleFromButton, openAtCursor, openAtPoint, close } =
    useRowMenu()
  const longPress = useLongPress(openAtPoint)

  const handleToggleSelection = useCallback(
    () => onToggleSelection?.(recipe),
    [onToggleSelection, recipe]
  )

  // While selecting, clicking the row toggles it instead of opening the recipe.
  const handleRowClick = useCallback(() => {
    if (selecting && onToggleSelection) onToggleSelection(recipe)
    else onRowClick(recipe)
  }, [selecting, onToggleSelection, onRowClick, recipe])

  const handleFavouriteClick = useCallback(
    () => onToggleFavourite(recipe),
    [onToggleFavourite, recipe]
  )

  const handlePlanClick = useCallback(() => onPlan(recipe), [onPlan, recipe])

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
  const favouriteClassName = `${ABOVE_HIT_AREA} flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-action ${recipe.is_favourite ? 'text-action hover:text-action-hover' : 'text-ink-tertiary hover:bg-control hover:text-action focus-visible:text-action'}`
  const favouriteAriaLabel = recipe.is_favourite
    ? t('recipes.removeFromFavourites')
    : t('recipes.addToFavourites')

  return (
    // The context menu is a pointer shortcut; keyboard users reach it via the row's menu button.
    // eslint-disable-next-line jsx-a11y/interactive-supports-focus
    <div
      role="row"
      className={`${compact ? `${ROW_CLASS} ${COMPACT_ROW_CLASS}` : ROW_CLASS} ${LONG_PRESS_TARGET_CLASS}`}
      data-recipe-id={recipe.id}
      data-menu-open={menu ? 'true' : undefined}
      data-selected={selected ? 'true' : undefined}
      data-active={active ? 'true' : undefined}
      aria-current={active ? 'true' : undefined}
      aria-selected={selecting ? selected : undefined}
      onContextMenu={openAtCursor}
      {...longPress}
    >
      {selecting && onToggleSelection && (
        <div role="cell" className="mr-3 flex shrink-0">
          <SelectCheckbox
            checked={selected}
            title={recipe.title}
            onToggle={handleToggleSelection}
            className={ABOVE_HIT_AREA}
          />
        </div>
      )}
      <div role="cell" className="flex min-w-0 flex-1 items-center gap-3.5">
        {!selecting && onToggleSelection && (
          <SelectCheckbox
            checked={false}
            title={recipe.title}
            onToggle={handleToggleSelection}
            className={`absolute left-5.5 top-3.5 z-raised opacity-0 shadow-sm group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 ${SHOW_ON_TOUCH}`}
          />
        )}
        <ThumbCell url={recipe.thumbnail_url} />
        <div className="min-w-0">
          <div className="flex min-w-0 items-center gap-1">
            <button
              type="button"
              data-primary-action=""
              data-recipe-primary=""
              aria-pressed={selecting ? selected : undefined}
              onClick={handleRowClick}
              className={`min-w-0 cursor-pointer text-left text-body font-bold leading-snug focus-visible:outline-none ${STRETCHED_HIT_AREA}`}
            >
              <span className="block truncate">{recipe.title}</span>
            </button>
            <button
              type="button"
              onClick={handleFavouriteClick}
              className={favouriteClassName}
              aria-label={favouriteAriaLabel}
            >
              <StarIcon filled={recipe.is_favourite} />
            </button>
          </div>
          {compact ? (
            <p className="mt-0.75 truncate text-xs text-ink-secondary">
              {subtitle}
            </p>
          ) : (
            <RecipeTags taxonomy={recipe.taxonomy} />
          )}
        </div>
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
          <div
            role="cell"
            className="flex items-center gap-1.25 tabular-nums text-ink-body"
          >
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
          <div role="cell" className="tabular-nums text-ink-body">
            {recipe.servings ?? <EmptyDash />}
          </div>
          <div role="cell" className="font-semibold tabular-nums text-ink">
            {recipe.kcal_per_serving ?? <EmptyDash />}
          </div>
          <div role="cell">
            <MacrosCell
              protein={recipe.protein_per_serving}
              fat={recipe.fat_per_serving}
              carbs={recipe.carbs_per_serving}
            />
          </div>
          <div role="cell">
            {authorName ? (
              <Avatar name={authorName} size="md" />
            ) : (
              <EmptyDash />
            )}
          </div>
        </div>
        <div role="cell" className={PLAN_SLOT_CLASS}>
          <button
            type="button"
            onClick={handlePlanClick}
            aria-label={t('a11y.library.planRecipe', { title: recipe.title })}
            className={PLAN_BUTTON_CLASS}
          >
            {t('recipes.plan')}
          </button>
        </div>
      </div>

      <div
        role="cell"
        className={`${ABOVE_HIT_AREA} ml-3 flex shrink-0 items-center`}
      >
        <RowMenu
          title={recipe.title}
          items={menu ? getMenuItems(recipe) : NO_MENU_ITEMS}
          menu={menu}
          onToggle={toggleFromButton}
          onClose={close}
        />
      </div>
    </div>
  )
}

export default memo(RecipeRow)
