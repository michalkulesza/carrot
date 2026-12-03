import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import type { RecipeOut } from '@carrot/shared/types'
import StarIcon from './StarIcon'
import ThumbCell from './ThumbCell'
import NumericCell from './NumericCell'
import MacroCell from './MacroCell'
import EmptyDash from './EmptyDash'
import RowMenu from './RowMenu'
import { formatDate, type MacroMax } from './helpers'
import HouseholdAvatarIndicators from '../HouseholdAvatarIndicators'

interface RecipeRowProps {
  recipe: RecipeOut
  showAddedBy: boolean
  cols: string
  macroMax: MacroMax
  onView: () => void
  onEdit: () => void
  onDelete: () => void
  onToggleFavourite: () => void
}

const RecipeRow = ({
  recipe,
  showAddedBy,
  cols,
  macroMax,
  onView,
  onEdit,
  onDelete,
  onToggleFavourite,
}: RecipeRowProps) => {
  const { t } = useTranslation()

  const handleFavouriteClick = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation()
      onToggleFavourite()
    },
    [onToggleFavourite]
  )

  const handleThumbClick = useCallback(
    (e: React.MouseEvent) => e.stopPropagation(),
    []
  )

  const handleMenuClick = useCallback(
    (e: React.MouseEvent) => e.stopPropagation(),
    []
  )

  const rowStyle = { gridTemplateColumns: cols }
  const starButtonClassName = `flex items-center justify-center w-full h-8 transition-colors rounded ${recipe.is_favourite ? 'text-action hover:text-action-hover' : 'text-ink-placeholder hover:text-action'}`
  const favouriteAriaLabel = recipe.is_favourite
    ? t('recipes.removeFromFavourites')
    : t('recipes.addToFavourites')

  return (
    <div
      style={rowStyle}
      className="group grid items-center gap-4 px-5 py-2.5 border-b border-control text-[15px] hover:bg-surface-card transition-colors cursor-pointer select-none"
      onClick={onView}
    >
      <button
        type="button"
        onClick={handleFavouriteClick}
        className={starButtonClassName}
        aria-label={favouriteAriaLabel}
      >
        <StarIcon filled={recipe.is_favourite} />
      </button>

      <div className="flex items-center" onClick={handleThumbClick}>
        <ThumbCell url={recipe.thumbnail_url} title={recipe.title} />
      </div>

      <div className="min-w-0 overflow-hidden">
        <p className="font-extrabold text-[15px] leading-snug line-clamp-2 text-pretty">
          {recipe.title}
        </p>
      </div>

      <NumericCell value={recipe.servings} centered />
      <NumericCell value={recipe.kcal_per_serving} />
      <MacroCell
        value={recipe.protein_per_serving}
        max={macroMax.protein}
        macro="protein"
      />
      <MacroCell
        value={recipe.fat_per_serving}
        max={macroMax.fat}
        macro="fat"
      />
      <MacroCell
        value={recipe.carbs_per_serving}
        max={macroMax.carbs}
        macro="carbs"
      />

      <HouseholdAvatarIndicators recipe={recipe} size="sm" />

      <div className="text-ink-body truncate overflow-hidden">
        {recipe.creator_handle ? `@${recipe.creator_handle}` : <EmptyDash />}
      </div>

      {showAddedBy && (
        <div className="text-ink-body truncate overflow-hidden">
          {recipe.added_by ?? <EmptyDash />}
        </div>
      )}

      <div className="text-[13px] text-ink-tertiary whitespace-nowrap overflow-hidden">
        {formatDate(recipe.created_at)}
      </div>

      <div
        className="sticky right-0 z-[1] bg-surface-raised group-hover:bg-surface-card transition-colors"
        onClick={handleMenuClick}
      >
        <RowMenu onView={onView} onEdit={onEdit} onDelete={onDelete} />
      </div>
    </div>
  )
}

export default RecipeRow
