import { memo, useCallback, useMemo } from 'react'
import { Star } from 'react-feather'
import { useTranslation } from 'react-i18next'
import {
  taxonomyEntries,
  taxonomyLabel,
  type TaxonomyEntry,
  type TaxonomyGroup,
} from '@carrot/shared/taxonomy'
import type { RecipeOut } from '@carrot/shared/types'
import { proxyUrl } from '../../utils/imageUtils'
import { FOCUS_RING } from '../../utils/focusRing'
import RecipeThumb from './RecipeThumb'
import { LONG_PRESS_TARGET_CLASS, useLongPress } from '../../hooks/useLongPress'
import RowMenu from '../../components/RecipesTable/RowMenu'
import {
  ABOVE_HIT_AREA,
  STRETCHED_HIT_AREA,
  SURFACE_FOCUS_RING,
} from '../../components/RecipesTable/helpers'
import { buildRowMenuItems } from '../../components/RecipesTable/rowMenuItems'
import { useRowMenu } from '../../components/RecipesTable/useRowMenu'

interface RecipeCardProps {
  recipe: RecipeOut
  onView: (recipe: RecipeOut) => void
  onEdit: (recipe: RecipeOut) => void
  onDelete: (recipe: RecipeOut) => void
  onToggleTag: (group: TaxonomyGroup, slug: string) => void
  onToggleFavourite: (recipe: RecipeOut) => void
}

const RecipeCard = ({
  recipe,
  onView,
  onEdit,
  onDelete,
  onToggleTag,
  onToggleFavourite,
}: RecipeCardProps) => {
  const { t } = useTranslation()
  const thumb = proxyUrl(recipe.thumbnail_url)
  const { menu, toggleFromButton, openAtCursor, openAtPoint, close } =
    useRowMenu()
  const longPress = useLongPress(openAtPoint)
  // Built only while the menu is open.
  const menuItems = useMemo(
    () =>
      menu
        ? buildRowMenuItems(t, {
            onView: () => onView(recipe),
            onEdit: () => onEdit(recipe),
            onDelete: () => onDelete(recipe),
          })
        : [],
    [menu, t, onView, onEdit, onDelete, recipe]
  )
  const handleView = useCallback(() => onView(recipe), [onView, recipe])
  const handleToggleFavourite = useCallback(
    () => onToggleFavourite(recipe),
    [onToggleFavourite, recipe]
  )

  const entries = taxonomyEntries(recipe.taxonomy)

  const favouriteLabel = recipe.is_favourite
    ? t('recipes.removeFromFavourites')
    : t('recipes.addToFavourites')

  return (
    <div
      onContextMenu={openAtCursor}
      {...longPress}
      className={`relative flex gap-3 items-start p-3 rounded-xl bg-surface-raised shadow-sm w-full text-left ${LONG_PRESS_TARGET_CLASS} active:opacity-70 transition-opacity cursor-pointer ${SURFACE_FOCUS_RING}`}
    >
      {thumb && <RecipeThumb src={thumb} />}
      <div className="flex-1 min-w-0">
        <button
          type="button"
          data-primary-action=""
          onClick={handleView}
          className={`block text-left font-semibold text-sm leading-snug line-clamp-2 cursor-pointer focus-visible:outline-none ${STRETCHED_HIT_AREA}`}
        >
          {recipe.title}
        </button>
        {recipe.creator_handle && (
          <p className="text-xs text-ink-tertiary mt-0.5">
            @{recipe.creator_handle}
          </p>
        )}
        <div className="flex gap-2 mt-1.5 flex-wrap">
          {recipe.servings != null && (
            <span className="text-xs text-action-ink font-medium bg-action/10 px-2 py-0.5 rounded-full">
              {t('recipes.servings', { count: recipe.servings })}
            </span>
          )}
          {recipe.kcal_per_serving != null && (
            <span className="text-xs text-allergen-ink font-medium bg-allergen px-2 py-0.5 rounded-full">
              {recipe.kcal_per_serving} kcal
            </span>
          )}
          {recipe.protein_per_serving != null && (
            <span className="text-xs text-ink-secondary font-medium bg-control px-2 py-0.5 rounded-full">
              {recipe.protein_per_serving}g {t('recipes.protein')}
            </span>
          )}
          {recipe.fat_per_serving != null && (
            <span className="text-xs text-ink-secondary font-medium bg-control px-2 py-0.5 rounded-full">
              {recipe.fat_per_serving}g {t('recipes.fat')}
            </span>
          )}
          {recipe.carbs_per_serving != null && (
            <span className="text-xs text-ink-secondary font-medium bg-control px-2 py-0.5 rounded-full">
              {recipe.carbs_per_serving}g {t('recipes.carbs')}
            </span>
          )}
        </div>
        {entries.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-1.5">
            {entries.map((entry) => (
              <RecipeCardTag
                key={`${entry.group}:${entry.slug}`}
                entry={entry}
                onToggleTag={onToggleTag}
              />
            ))}
          </div>
        )}
      </div>
      <div className={`${ABOVE_HIT_AREA} flex items-center gap-1 self-center`}>
        <button
          type="button"
          onClick={handleToggleFavourite}
          className={`w-8 h-8 flex items-center justify-center rounded-lg transition-colors motion-reduce:transition-none cursor-pointer ${FOCUS_RING} ${recipe.is_favourite ? 'text-action' : 'text-ink-tertiary hover:text-action'}`}
          aria-label={favouriteLabel}
        >
          <Star
            size={14}
            fill={recipe.is_favourite ? 'currentColor' : 'none'}
            aria-hidden={true}
          />
        </button>
        <RowMenu
          title={recipe.title}
          items={menuItems}
          menu={menu}
          onToggle={toggleFromButton}
          onClose={close}
        />
      </div>
    </div>
  )
}

interface RecipeCardTagProps {
  entry: TaxonomyEntry
  onToggleTag: (group: TaxonomyGroup, slug: string) => void
}

const RecipeCardTag = ({ entry, onToggleTag }: RecipeCardTagProps) => {
  const { t } = useTranslation()

  const handleClick = useCallback(
    () => onToggleTag(entry.group, entry.slug),
    [onToggleTag, entry]
  )
  const label = taxonomyLabel(t, entry.group, entry.slug)

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label={t('a11y.library.filterByTag', { tag: label })}
      className={`${ABOVE_HIT_AREA} inline-flex min-h-6 items-center text-xs font-medium px-2 py-0.5 rounded-full bg-action-tint/15 text-action-tint-ink cursor-pointer hover:bg-action-tint/25 transition-colors motion-reduce:transition-none ${FOCUS_RING}`}
    >
      {label}
    </button>
  )
}

export default memo(RecipeCard)
