import { memo, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { MealPlanEntry } from '@carrot/shared/types'
import ContextMenuIcon from '../../components/ContextMenu/ContextMenuIcon'
import DishChip from './DishChip'
import type { DishActions } from './dishActions'
import { ENTRY_DRAG_TYPE, RECIPE_DRAG_TYPE, isPlanDrag } from './dragTypes'
import { formatDayLabel } from './helpers'
import { FOCUS_RING } from '../../utils/focusRing'
import DayDate from './DayDate'
import { ADD_BUTTON_SIZE, ROW_FRAME, TODAY_ROW } from './planStyles'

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
  if (isToday) return TODAY_ROW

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
  const [flashedId, setFlashedId] = useState<number | null>(null)
  const isFlashing = focusId !== null && flashedId !== focusId
  const rowRef = useRef<HTMLLIElement>(null)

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
    const timer = setTimeout(() => setFlashedId(focusId), FLASH_MS)

    return () => clearTimeout(timer)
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
    // Row click is a pointer shortcut; the add button inside is the keyboard path.
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions
    <li
      ref={rowRef}
      onClick={handleOpen}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`${ROW_FRAME} cursor-pointer transition-colors motion-reduce:transition-none ${rowTone(isSelected, isToday, isOver, isFlashing)}`}
    >
      <DayDate date={date} locale={locale} isToday={isToday} />
      {entries.length === 0 ? (
        <span className="min-w-0 flex-1 text-meta text-ink-tertiary">
          {t('mealPlan.free')}
        </span>
      ) : (
        <ul className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          {entries.map((entry) => (
            <li key={entry.id} className="min-w-0">
              <DishChip entry={entry} actions={actions} />
            </li>
          ))}
        </ul>
      )}
      <button
        type="button"
        data-day-add={date}
        onClick={(event) => {
          event.stopPropagation()
          handleOpen()
        }}
        aria-label={t('mealPlan.addDishTo', {
          day: formatDayLabel(date, locale),
        })}
        aria-pressed={isSelected}
        className={`flex ${ADD_BUTTON_SIZE} cursor-pointer items-center justify-center transition-colors ${FOCUS_RING} motion-reduce:transition-none ${
          isSelected
            ? 'bg-action text-action-foreground hover:bg-action-hover'
            : 'bg-control text-ink hover:bg-control-hover'
        }`}
      >
        <ContextMenuIcon path="M12 5v14M5 12h14" size={18} strokeWidth={2.4} />
      </button>
    </li>
  )
}

export default memo(DayRow)
