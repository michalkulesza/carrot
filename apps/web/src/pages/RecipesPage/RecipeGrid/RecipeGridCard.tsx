import { memo, useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, Clock, Star } from 'react-feather'
import type { RecipeOut } from '@carrot/shared/types'
import Avatar from '../../../components/Avatar'
import NetworkImage from '../../../components/NetworkImage'
import RecipeTags from '../../../components/RecipesTable/RecipeTags'
import RowMenu from '../../../components/RecipesTable/RowMenu'
import { useRowMenu } from '../../../components/RecipesTable/useRowMenu'
import type { ContextMenuEntry } from '../../../components/ContextMenu/types'
import { STRETCHED_HIT_AREA } from '../../../components/RecipesTable/helpers'
import { formatCookingTime } from '../../../utils/formatCookingTime'
import { proxyUrl } from '../../../utils/imageUtils'
import {
  LONG_PRESS_TARGET_CLASS,
  useLongPress,
} from '../../../hooks/useLongPress'
import {
  FAVOURITE_BUTTON_CLASS,
  MENU_WRAPPER_CLASS,
  getCardClass,
  getCheckboxClass,
} from './helpers'

interface RecipeGridCardProps {
  recipe: RecipeOut
  getMenuItems: (recipe: RecipeOut) => ContextMenuEntry[]
  onOpen: (recipe: RecipeOut) => void
  onToggleFavourite: (recipe: RecipeOut) => void
  isSelecting: boolean
  isSelected: boolean
  isActive: boolean
  onToggleSelected: (id: string) => void
}

const NO_MENU_ITEMS: ContextMenuEntry[] = []
const IMAGE_CLASS = 'h-42.5 w-full'

const RecipeGridCard = ({
  recipe,
  getMenuItems,
  onOpen,
  onToggleFavourite,
  isSelecting,
  isSelected,
  isActive,
  onToggleSelected,
}: RecipeGridCardProps) => {
  const { t } = useTranslation()
  const { menu, toggleFromButton, openAtCursor, openAtPoint, close } =
    useRowMenu()
  const longPress = useLongPress(openAtPoint)

  const activate = useCallback(() => {
    if (isSelecting) onToggleSelected(recipe.id)
    else onOpen(recipe)
  }, [isSelecting, onToggleSelected, onOpen, recipe])

  const handleFavouriteClick = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation()
      onToggleFavourite(recipe)
    },
    [onToggleFavourite, recipe]
  )

  const handleCheckboxClick = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation()
      onToggleSelected(recipe.id)
    },
    [onToggleSelected, recipe.id]
  )

  const imageUrl = proxyUrl(recipe.thumbnail_url)
  const authorName = recipe.added_by ?? recipe.creator_handle

  return (
    <div
      className={`${getCardClass(isSelected || isActive)} ${LONG_PRESS_TARGET_CLASS}`}
      data-recipe-id={recipe.id}
      data-menu-open={menu ? 'true' : undefined}
      onContextMenu={openAtCursor}
      {...longPress}
    >
      <div className="relative">
        {imageUrl ? (
          <NetworkImage
            src={imageUrl}
            size="card"
            alt=""
            className={IMAGE_CLASS}
          />
        ) : (
          <div
            className={`${IMAGE_CLASS} flex items-center justify-center bg-control text-display text-ink-tertiary`}
            aria-hidden="true"
          >
            🍽
          </div>
        )}

        <button
          type="button"
          role="checkbox"
          aria-checked={isSelected}
          aria-label={t('recipes.selectRecipe', { title: recipe.title })}
          onClick={handleCheckboxClick}
          className={getCheckboxClass(isSelected, isSelecting)}
        >
          <Check size={14} strokeWidth={3.5} aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={handleFavouriteClick}
          aria-label={
            recipe.is_favourite
              ? t('recipes.removeFromFavourites')
              : t('recipes.addToFavourites')
          }
          className={`absolute right-2.5 top-2.5 z-raised ${FAVOURITE_BUTTON_CLASS} ${recipe.is_favourite ? 'text-action' : ''}`}
        >
          <Star
            size={16}
            fill={recipe.is_favourite ? 'currentColor' : 'none'}
            aria-hidden="true"
          />
        </button>

        {recipe.total_time_minutes != null && (
          <span className="absolute bottom-2.5 left-2.5 flex items-center gap-1 rounded-full bg-surface-raised/90 px-2.25 py-1 text-xs font-semibold tabular-nums text-ink-body">
            <Clock size={12} aria-hidden="true" />
            {formatCookingTime(recipe.total_time_minutes, t)}
          </span>
        )}

        <div className={MENU_WRAPPER_CLASS}>
          <RowMenu
            title={recipe.title}
            items={menu ? getMenuItems(recipe) : NO_MENU_ITEMS}
            menu={menu}
            onToggle={toggleFromButton}
            onClose={close}
          />
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-2 px-3.5 pb-3.5 pt-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            data-primary-action=""
            data-recipe-primary=""
            aria-pressed={isSelecting ? isSelected : undefined}
            onClick={activate}
            className={`min-w-0 flex-1 cursor-pointer text-left text-body font-bold text-ink focus-visible:outline-none ${STRETCHED_HIT_AREA}`}
          >
            <span className="block truncate">{recipe.title}</span>
          </button>
          {authorName && <Avatar name={authorName} size="sm" />}
        </div>
        <div className="flex items-center gap-1.5">
          <div className="min-w-0 flex-1 [&>div]:mt-0">
            <RecipeTags taxonomy={recipe.taxonomy} />
          </div>
          {recipe.kcal_per_serving != null && (
            <span className="shrink-0 text-xs text-ink-tertiary">
              <b className="font-bold text-ink">{recipe.kcal_per_serving}</b>{' '}
              {t('recipes.kcalUnit')}
            </span>
          )}
        </div>
      </div>
    </div>
  )
}

export default memo(RecipeGridCard)
