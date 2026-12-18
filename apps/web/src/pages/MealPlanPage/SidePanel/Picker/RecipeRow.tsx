import { memo, useEffect, useRef, useState } from 'react'
import type { DragEvent } from 'react'
import { Check, Plus } from 'react-feather'
import { useTranslation } from 'react-i18next'
import type { RecipeOut } from '@carrot/shared/types'
import { formatCookingTime } from '../../../../utils/formatCookingTime'
import { proxyUrl } from '../../../../utils/imageUtils'
import RecipeThumb from '../../RecipeThumb'
import { useDragCopy } from '../../useDragCopy'

const RECIPE_DRAG_TYPE = 'application/x-carrot-recipe-id'
const CLICK_GRACE_MS = 700

interface RecipeRowProps {
  recipe: RecipeOut
  added: boolean
  onAdd: (recipe: RecipeOut) => void
}

const RecipeRow = ({ recipe, added, onAdd }: RecipeRowProps) => {
  const { t, i18n } = useTranslation()
  const [pending, setPending] = useState(false)
  const { showDragCopy, hideDragCopy } = useDragCopy()
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  useEffect(() => () => clearTimeout(timer.current), [])

  const handleAdd = () => {
    if (pending || added) return

    setPending(true)
    onAdd(recipe)
    timer.current = setTimeout(() => setPending(false), CLICK_GRACE_MS)
  }

  const handleDragStart = (event: DragEvent<HTMLDivElement>) => {
    event.dataTransfer.setData(RECIPE_DRAG_TYPE, recipe.id)
    event.dataTransfer.effectAllowed = 'copy'
    showDragCopy(event, 'bg-surface-card')
  }

  const meta = [
    formatCookingTime(recipe.total_time_minutes, t),
    recipe.kcal_per_serving != null
      ? t('recipes.kcalValue', {
          value: new Intl.NumberFormat(i18n.language, {
            maximumFractionDigits: 0,
          }).format(recipe.kcal_per_serving),
        })
      : '',
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <div
      draggable
      onDragStart={handleDragStart}
      onDragEnd={hideDragCopy}
      className="flex cursor-grab items-center gap-3 rounded-control p-1.5 active:cursor-grabbing"
    >
      <RecipeThumb
        src={proxyUrl(recipe.thumbnail_url)}
        alt=""
        size="thumb"
        className="h-10.5 w-10.5 shrink-0 rounded-xl object-cover"
      />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-bold text-ink">{recipe.title}</p>
        {meta && <p className="truncate text-xs text-ink-secondary">{meta}</p>}
      </div>
      <button
        type="button"
        onClick={handleAdd}
        aria-disabled={pending || undefined}
        aria-label={
          added
            ? `${recipe.title}: ${t('mealPlan.alreadyOnDay')}`
            : t('mealPlan.panel.addRecipe', { title: recipe.title })
        }
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-action ${pending ? 'opacity-60' : ''} ${
          added
            ? 'bg-action-tint text-action-ink'
            : `bg-control text-ink-body ${pending ? '' : 'hover:bg-control-hover hover:text-ink'}`
        }`}
      >
        {added ? (
          <Check size={16} aria-hidden="true" />
        ) : (
          <Plus size={16} aria-hidden="true" />
        )}
      </button>
    </div>
  )
}

export default memo(RecipeRow)
