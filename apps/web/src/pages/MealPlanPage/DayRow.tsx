import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { MealPlanEntry } from '@carrot/shared/types'
import ContextMenuIcon from '../../components/ContextMenu/ContextMenuIcon'
import DishChip from './DishChip'
import type { DishActions } from './dishActions'
import { ENTRY_DRAG_TYPE, RECIPE_DRAG_TYPE, isPlanDrag } from './dragTypes'
import { formatDayLabel } from './helpers'
import { dayOfMonth, formatWeekdayShort } from './weekUtils'

interface DayRowProps {
  date: string
  locale: string
  entries: MealPlanEntry[]
  isToday: boolean
  isSelected: boolean
  /** Changes each time something asks for this day to be shown; null when nothing does. */
  focusId: number | null
  actions: DishActions
  onOpenPicker: (date: string) => void
  onDropEntry: (entryId: string, date: string) => void
  onDropRecipe: (recipeId: string, date: string) => void
}

const FLASH_MS = 1600

const rowTone = (
  isSelected: boolean,
  isToday: boolean,
  isOver: boolean,
  isFlashing: boolean
) => {
  if (isFlashing) return 'bg-action-tint ring-2 ring-inset ring-action'
  if (isOver) return 'bg-action-tint'
  if (isSelected) return 'bg-action-tint/60 shadow-sm'
  if (isToday) return 'bg-action-tint/30'

  return ''
}

/** One day: date column, its dishes, and a + button. Clicking the row opens the picker for it. */
const DayRow = ({
  date,
  locale,
  entries,
  isToday,
  isSelected,
  focusId,
  actions,
  onOpenPicker,
  onDropEntry,
  onDropRecipe,
}: DayRowProps) => {
  const { t } = useTranslation()
  const [isOver, setIsOver] = useState(false)
  const [isFlashing, setIsFlashing] = useState(false)
  const rowRef = useRef<HTMLDivElement>(null)

  // Scroll the row into view and flash it; a repeated request restarts the flash.
  useEffect(() => {
    if (focusId === null) return

    const reduceMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches
    rowRef.current?.scrollIntoView({
      block: 'center',
      behavior: reduceMotion ? 'auto' : 'smooth',
    })
    setIsFlashing(true)
    const timer = setTimeout(() => setIsFlashing(false), FLASH_MS)

    return () => {
      clearTimeout(timer)
      setIsFlashing(false)
    }
  }, [focusId])

  const handleOpen = () => onOpenPicker(date)
  const handleDragOver = (event: React.DragEvent) => {
    if (!isPlanDrag(Array.from(event.dataTransfer.types))) return

    event.preventDefault()
    setIsOver(true)
  }
  const handleDragLeave = (event: React.DragEvent) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null))
      setIsOver(false)
  }
  const handleDrop = (event: React.DragEvent) => {
    setIsOver(false)
    const recipeId = event.dataTransfer.getData(RECIPE_DRAG_TYPE)
    const entryId = event.dataTransfer.getData(ENTRY_DRAG_TYPE)
    if (!recipeId && !entryId) return

    event.preventDefault()
    if (recipeId) onDropRecipe(recipeId, date)
    else if (!entries.some((entry) => entry.id === entryId))
      onDropEntry(entryId, date)
  }

  return (
    <div
      ref={rowRef}
      onClick={handleOpen}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`flex min-h-[52px] cursor-pointer items-center gap-2 rounded-2xl border-b border-divider py-2 pl-1.5 pr-3 transition-colors last:border-b-0 motion-reduce:transition-none ${rowTone(isSelected, isToday, isOver, isFlashing)}`}
    >
      <div className="flex w-[58px] shrink-0 flex-col items-center">
        <span
          className={`text-[11px] font-extrabold uppercase tracking-[0.08em] ${isToday ? 'text-action-ink' : 'text-ink-tertiary'}`}
        >
          {formatWeekdayShort(date, locale)}
        </span>
        <span
          className={`text-xl font-extrabold leading-tight ${isToday ? 'text-action' : 'text-ink'}`}
        >
          {dayOfMonth(date)}
        </span>
      </div>
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
        {entries.length === 0 ? (
          <span className="text-[13.5px] text-ink-tertiary">
            {t('mealPlan.free')}
          </span>
        ) : (
          entries.map((entry) => (
            <DishChip key={entry.id} entry={entry} actions={actions} />
          ))
        )}
      </div>
      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation()
          handleOpen()
        }}
        aria-label={t('mealPlan.addDishTo', {
          day: formatDayLabel(date, locale),
        })}
        aria-pressed={isSelected}
        className={`flex h-[34px] w-[34px] shrink-0 cursor-pointer items-center justify-center rounded-[11px] transition-colors focus-visible:outline-2 focus-visible:outline-action motion-reduce:transition-none ${
          isSelected
            ? 'bg-action text-action-foreground hover:bg-action-hover'
            : 'bg-control text-ink hover:bg-control-hover'
        }`}
      >
        <ContextMenuIcon path="M12 5v14M5 12h14" size={18} strokeWidth={2.4} />
      </button>
    </div>
  )
}

export default DayRow
