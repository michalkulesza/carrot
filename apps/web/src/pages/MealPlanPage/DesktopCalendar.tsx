import { useCallback, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'react-feather'
import { useTranslation } from 'react-i18next'
import { Spinner } from '@heroui/react'
import type { CalendarDate } from '@internationalized/date'
import type { MealPlanEntry } from '@carrot/shared/types'
import {
  formatMonthYear,
  weekdayShortByIndex,
} from '@carrot/shared/utils/dateUtils'
import { buildCalendarCells } from './helpers'
import type { ContextMenuAnchor } from '../../components/ContextMenu/types'
import CalendarDayCell from './CalendarDayCell'

const NO_ENTRIES: MealPlanEntry[] = []

interface DesktopCalendarProps {
  viewYear: number
  viewMonth: number
  locale: string
  entriesByDate: Map<string, MealPlanEntry[]>
  loading: boolean
  todayDate: CalendarDate
  weekStart: number
  onPrev: () => void
  onNext: () => void
  onToday: () => void
  onCellClick: (dateStr: string) => void
  onEntryClick: (entry: MealPlanEntry) => void
  onAddToList: (entry: MealPlanEntry, anchor: ContextMenuAnchor) => void
  onMoveEntry: (id: string, to: string) => void
}

const DesktopCalendar = ({
  viewYear,
  viewMonth,
  locale,
  entriesByDate,
  loading,
  todayDate,
  weekStart,
  onPrev,
  onNext,
  onToday,
  onCellClick,
  onEntryClick,
  onAddToList,
  onMoveEntry,
}: DesktopCalendarProps) => {
  const { t } = useTranslation()
  const [dragSource, setDragSource] = useState<MealPlanEntry | null>(null)
  const [dragOverDate, setDragOverDate] = useState<string | null>(null)

  const dayHeaders = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) =>
        weekdayShortByIndex((weekStart + i) % 7, locale)
      ),
    [weekStart, locale]
  )

  const cells = useMemo(
    () => buildCalendarCells(viewYear, viewMonth, weekStart, todayDate),
    [viewYear, viewMonth, weekStart, todayDate]
  )

  const getCellClickHandler = useCallback(
    (dateStr: string) => () => onCellClick(dateStr),
    [onCellClick]
  )

  const handleChipDragStart = useCallback((entry: MealPlanEntry) => {
    setDragSource(entry)
  }, [])

  const handleChipDragEnd = useCallback(() => {
    setDragSource(null)
    setDragOverDate(null)
  }, [])

  const handleCellDragOver = useCallback((dateStr: string) => {
    setDragOverDate(dateStr)
  }, [])

  const handleCellDragLeave = useCallback((dateStr: string) => {
    setDragOverDate((current) => (current === dateStr ? null : current))
  }, [])

  const handleCellDrop = useCallback(
    (dateStr: string) => {
      if (dragSource && dragSource.date !== dateStr) {
        onMoveEntry(dragSource.id, dateStr)
      }
      setDragSource(null)
      setDragOverDate(null)
    },
    [dragSource, onMoveEntry]
  )

  return (
    <div className="flex flex-col gap-4 px-4 md:px-6 py-4 pb-24">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold">
          {formatMonthYear(new Date(viewYear, viewMonth - 1, 1), locale)}
        </h2>
        <div className="flex items-center gap-2">
          <button
            onClick={onToday}
            className="px-3 py-1.5 text-sm font-medium rounded-lg border border-line hover:bg-control transition-colors"
          >
            {t('mealPlan.today')}
          </button>
          <div className="flex">
            <button
              onClick={onPrev}
              className="p-1.5 rounded-l-lg border border-line hover:bg-control transition-colors"
              aria-label={t('mealPlan.prevMonth')}
            >
              <ChevronLeft size={16} />
            </button>
            <button
              onClick={onNext}
              className="p-1.5 rounded-r-lg border border-l-0 border-line hover:bg-control transition-colors"
              aria-label={t('mealPlan.nextMonth')}
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-7 border-l border-t border-line rounded-xl overflow-hidden">
        {dayHeaders.map((h) => (
          <div
            key={h}
            className="border-r border-b border-line bg-surface-card py-2.5 text-center text-xs font-semibold uppercase tracking-wide text-ink-tertiary"
          >
            {h}
          </div>
        ))}

        {loading ? (
          <div className="col-span-7 flex items-center justify-center h-48">
            <Spinner />
          </div>
        ) : (
          cells.map((cell) => (
            <CalendarDayCell
              key={cell.dateStr}
              cell={cell}
              entries={entriesByDate.get(cell.dateStr) ?? NO_ENTRIES}
              onClick={getCellClickHandler(cell.dateStr)}
              onEntryClick={onEntryClick}
              onAddToList={onAddToList}
              draggingEntryId={dragSource?.id ?? null}
              isDropTarget={dragOverDate === cell.dateStr}
              onChipDragStart={handleChipDragStart}
              onChipDragEnd={handleChipDragEnd}
              onCellDragOver={() => handleCellDragOver(cell.dateStr)}
              onCellDragLeave={() => handleCellDragLeave(cell.dateStr)}
              onCellDrop={() => handleCellDrop(cell.dateStr)}
            />
          ))
        )}
      </div>
    </div>
  )
}

export default DesktopCalendar
