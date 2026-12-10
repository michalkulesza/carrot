import { useCallback, useMemo } from 'react'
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
import RecipeThumb from './RecipeThumb'
import RowMenu from '../../components/RecipesTable/RowMenu'
import { buildRowMenuItems } from '../../components/RecipesTable/rowMenuItems'
import { useRowMenu } from '../../components/RecipesTable/useRowMenu'

interface RecipeCardProps {
  recipe: RecipeOut
  onView: () => void
  onEdit: () => void
  onDelete: () => void
  onToggleTag: (group: TaxonomyGroup, slug: string) => void
  onToggleFavourite: () => void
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
  const { menu, toggleFromButton, openAtCursor, close } = useRowMenu()
  const menuItems = useMemo(
    () => buildRowMenuItems(t, { onView, onEdit, onDelete }),
    [t, onView, onEdit, onDelete]
  )

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') onView()
    },
    [onView]
  )

  const handleFavouriteAreaClick = useCallback((e: React.MouseEvent) => {
    e.stopPropagation()
  }, [])

  const entries = taxonomyEntries(recipe.taxonomy)

  const favouriteLabel = recipe.is_favourite
    ? t('recipes.removeFromFavourites')
    : t('recipes.addToFavourites')

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onView}
      onKeyDown={handleKeyDown}
      onContextMenu={openAtCursor}
      className="flex gap-3 items-start p-3 rounded-xl bg-surface-raised shadow-sm w-full text-left active:opacity-70 transition-opacity cursor-pointer"
    >
      {thumb && <RecipeThumb src={thumb} alt={recipe.title} />}
      <div className="flex-1 min-w-0">
        <p className="font-semibold text-sm leading-snug line-clamp-2">
          {recipe.title}
        </p>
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
      <div
        className="flex items-center gap-1 self-center"
        onClick={handleFavouriteAreaClick}
      >
        <button
          type="button"
          onClick={onToggleFavourite}
          className={`w-8 h-8 flex items-center justify-center rounded-lg transition-colors ${recipe.is_favourite ? 'text-action' : 'text-ink-placeholder hover:text-action'}`}
          aria-label={favouriteLabel}
        >
          <Star
            size={14}
            fill={recipe.is_favourite ? 'currentColor' : 'none'}
            aria-hidden={true}
          />
        </button>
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

interface RecipeCardTagProps {
  entry: TaxonomyEntry
  onToggleTag: (group: TaxonomyGroup, slug: string) => void
}

const RecipeCardTag = ({ entry, onToggleTag }: RecipeCardTagProps) => {
  const { t } = useTranslation()

  const handleClick = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation()
      onToggleTag(entry.group, entry.slug)
    },
    [onToggleTag, entry]
  )

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.stopPropagation()
        onToggleTag(entry.group, entry.slug)
      }
    },
    [onToggleTag, entry]
  )

  return (
    <span
      role="button"
      tabIndex={0}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      className="text-xs font-medium px-2 py-0.5 rounded-full bg-action-tint/15 text-action-tint-ink cursor-pointer hover:bg-action-tint/25 transition-colors"
    >
      {taxonomyLabel(t, entry.group, entry.slug)}
    </span>
  )
}

export default RecipeCard
