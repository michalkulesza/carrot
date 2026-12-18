import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Check, ChevronLeft, ChevronRight } from 'react-feather'
import { useTranslation } from 'react-i18next'
import { useMealPlan } from '@carrot/shared/hooks/useMealPlan'
import { useMealPlanMutations } from '@carrot/shared/hooks/useMealPlanMutations'
import { usePreferences } from '@carrot/shared/hooks/usePreferences'
import {
  ModalContainer,
  ModalDialog,
  ModalHeader,
  ModalBody,
  toast,
} from '@heroui/react'
import {
  toYYYYMM,
  toISODate,
  formatMonthYear,
  weekdayShortByIndex,
} from '@carrot/shared/utils/dateUtils'
import Modal from './AnimatedModal'
import Skeleton from './Skeleton'
import SkeletonRegion from './Skeleton/SkeletonRegion'
import ModalTitle from './ModalTitle'
import { FOCUS_RING } from '../utils/focusRing'
import { defaultWeekStartDay } from '@carrot/shared/utils/defaultWeekStart'

interface AssignToMealPlanModalProps {
  isOpen: boolean
  onClose: () => void
  /** One recipe to plan. Use `recipeIds` to plan several on the same day. */
  recipeId?: string
  recipeIds?: readonly string[]
  /** Runs once the entries were saved. */
  onAssigned?: () => void
  /** Runs when saving the entries failed (an error toast is shown either way). */
  onFailed?: () => void
}

const startOfMonth = (date: Date) =>
  new Date(date.getFullYear(), date.getMonth(), 1)

const buildMonthGrid = (
  monthDate: Date,
  weekStart: number
): (Date | null)[] => {
  const year = monthDate.getFullYear()
  const month = monthDate.getMonth()
  const firstWeekday = new Date(year, month, 1).getDay()
  const startPad = (firstWeekday - weekStart + 7) % 7
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const cells: (Date | null)[] = []
  for (let i = 0; i < startPad; i++) cells.push(null)
  for (let d = 1; d <= daysInMonth; d++) cells.push(new Date(year, month, d))
  while (cells.length % 7 !== 0) cells.push(null)

  return cells
}

const chunk = <T,>(arr: T[], size: number): T[][] => {
  const rows: T[][] = []
  for (let i = 0; i < arr.length; i += size) rows.push(arr.slice(i, i + size))

  return rows
}

const dayCellBaseClassName =
  'relative w-9 h-9 rounded-full flex items-center justify-center text-sm transition-colors motion-reduce:transition-none'

const getDayCellClassName = (
  isJustAssigned: boolean,
  isAlreadyAssigned: boolean,
  isToday: boolean
) => {
  if (isJustAssigned)
    return `${dayCellBaseClassName} bg-success-check text-white`
  if (isAlreadyAssigned)
    return `${dayCellBaseClassName} border-2 border-success-check text-success-ink font-semibold`
  if (isToday)
    return `${dayCellBaseClassName} border-2 border-action text-action-ink font-semibold`

  return `${dayCellBaseClassName} text-ink-body hover:bg-control`
}

interface MonthNavButtonProps {
  direction: 'prev' | 'next'
  onClick: () => void
  ariaLabel: string
}

const MonthNavButton = ({
  direction,
  onClick,
  ariaLabel,
}: MonthNavButtonProps) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={ariaLabel}
    className={`cursor-pointer p-1.5 rounded-lg text-ink-secondary hover:bg-control transition-colors motion-reduce:transition-none ${FOCUS_RING}`}
  >
    {direction === 'prev' ? (
      <ChevronLeft aria-hidden="true" size={18} />
    ) : (
      <ChevronRight aria-hidden="true" size={18} />
    )}
  </button>
)

interface CalendarDayCellProps {
  date: Date
  isToday: boolean
  isJustAssigned: boolean
  isAlreadyAssigned: boolean
  /** The month's planned days are still loading: the day's state is unknown. */
  isLoading: boolean
  disabled: boolean
  ariaLabel: string
  onSelect: (date: Date) => void
}

const CalendarDayCell = ({
  date,
  isToday,
  isJustAssigned,
  isAlreadyAssigned,
  isLoading,
  disabled,
  ariaLabel,
  onSelect,
}: CalendarDayCellProps) => {
  const handlePress = useCallback(() => onSelect(date), [onSelect, date])

  return (
    <button
      type="button"
      onClick={handlePress}
      disabled={disabled || isLoading}
      aria-label={ariaLabel}
      aria-current={isToday ? 'date' : undefined}
      className={`aspect-square flex cursor-pointer items-center justify-center rounded-full disabled:cursor-default disabled:opacity-60 ${FOCUS_RING}`}
    >
      <span
        className={getDayCellClassName(
          isJustAssigned,
          isAlreadyAssigned,
          isToday
        )}
      >
        {isLoading && <Skeleton className="absolute inset-0 rounded-full" />}
        <span className="relative">
          {isJustAssigned ? (
            <Check aria-hidden="true" size={16} />
          ) : (
            date.getDate()
          )}
        </span>
        {/* Glyphs beside the border colours, so the states are not colour-only. */}
        {isAlreadyAssigned && (
          <Check
            aria-hidden="true"
            size={10}
            strokeWidth={3}
            className="absolute -right-0.5 -top-0.5 rounded-full bg-surface-raised"
          />
        )}
        {isToday && !isAlreadyAssigned && !isJustAssigned && (
          <span
            aria-hidden="true"
            className="absolute bottom-1 size-1 rounded-full bg-action"
          />
        )}
      </span>
    </button>
  )
}

const AssignToMealPlanModal = ({
  isOpen,
  onClose,
  recipeId,
  recipeIds,
  onAssigned,
  onFailed,
}: AssignToMealPlanModalProps) => {
  const { t, i18n } = useTranslation()
  const { preferences } = usePreferences()
  const weekStart =
    preferences?.week_start_day ?? defaultWeekStartDay(i18n.language)

  const today = useMemo(() => {
    const d = new Date()
    d.setHours(0, 0, 0, 0)

    return d
  }, [])

  const [visibleMonth, setVisibleMonth] = useState(() => startOfMonth(today))
  const [justAssigned, setJustAssigned] = useState<string | null>(null)

  // Stays locked after success until the modal closes, so a second date can't be added.
  const lockedRef = useRef(false)
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(
    () => () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current)
    },
    []
  )

  const monthKey = toYYYYMM(visibleMonth)
  const { entries, isLoading: entriesLoading } = useMealPlan(monthKey)
  const { addEntries } = useMealPlanMutations()
  const idsKey = (recipeIds ?? (recipeId ? [recipeId] : [])).join(',')
  const plannedRecipeIds = useMemo(
    () => (idsKey ? idsKey.split(',') : []),
    [idsKey]
  )

  const assignedDates = useMemo(
    () =>
      new Set(
        entries
          .filter((e) => e.recipe && plannedRecipeIds.includes(e.recipe.id))
          .map((e) => e.date)
      ),
    [entries, plannedRecipeIds]
  )

  const handleOpenChange = useCallback(
    (open: boolean) => {
      if (!open) {
        setVisibleMonth(startOfMonth(today))
        setJustAssigned(null)
        lockedRef.current = false
        onClose()
      }
    },
    [today, onClose]
  )

  const handleSelectDate = useCallback(
    (date: Date) => {
      if (lockedRef.current) return
      lockedRef.current = true
      const isoDate = toISODate(date)
      setJustAssigned(isoDate)

      addEntries.mutate(
        {
          date: isoDate,
          items: plannedRecipeIds.map((id) => ({ recipeId: id })),
        },
        {
          onSuccess: () => {
            onAssigned?.()
            closeTimerRef.current = setTimeout(
              () => handleOpenChange(false),
              500
            )
          },
          onError: () => {
            lockedRef.current = false
            setJustAssigned(null)
            toast.danger(t('mealPlan.addFailed'), { timeout: 4000 })
            onFailed?.()
          },
        }
      )
    },
    [plannedRecipeIds, addEntries, handleOpenChange, onAssigned, onFailed, t]
  )

  const handlePrevMonth = useCallback(() => {
    setVisibleMonth((m) => new Date(m.getFullYear(), m.getMonth() - 1, 1))
  }, [])

  const handleNextMonth = useCallback(() => {
    setVisibleMonth((m) => new Date(m.getFullYear(), m.getMonth() + 1, 1))
  }, [])

  const cells = useMemo(
    () => buildMonthGrid(visibleMonth, weekStart),
    [visibleMonth, weekStart]
  )
  const rows = useMemo(() => chunk(cells, 7), [cells])
  const weekdayLabels = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) =>
        weekdayShortByIndex((weekStart + i) % 7, i18n.language)
      ),
    [weekStart, i18n.language]
  )
  const todayIso = useMemo(() => toISODate(today), [today])

  return (
    <Modal isOpen={isOpen} onOpenChange={handleOpenChange}>
      <ModalContainer size="sm" className="!rounded-xl overflow-hidden">
        <ModalDialog>
          <ModalHeader className="flex-col gap-0 pb-0">
            <div className="flex items-center justify-between w-full">
              <MonthNavButton
                direction="prev"
                onClick={handlePrevMonth}
                ariaLabel={t('mealPlan.prevMonth')}
              />
              {/* The dialog is named by the action; the month is a live label so paging is heard. */}
              <ModalTitle className="sr-only">
                {t('mealPlan.addToMealPlan')}
              </ModalTitle>
              <span aria-live="polite" className="text-body font-semibold">
                {formatMonthYear(visibleMonth, i18n.language)}
              </span>
              <MonthNavButton
                direction="next"
                onClick={handleNextMonth}
                ariaLabel={t('mealPlan.nextMonth')}
              />
            </div>
          </ModalHeader>
          <ModalBody className="pt-3 pb-5">
            <div className="grid grid-cols-7 mb-1">
              {weekdayLabels.map((label, i) => (
                <span
                  key={i}
                  className="text-center text-label font-semibold uppercase tracking-wide text-ink-tertiary"
                >
                  {label}
                </span>
              ))}
            </div>
            {entriesLoading && <SkeletonRegion>{null}</SkeletonRegion>}
            <div className="flex flex-col gap-1">
              {rows.map((row, rowIndex) => (
                <div key={rowIndex} className="grid grid-cols-7">
                  {row.map((date, i) => {
                    if (!date) return <div key={i} className="aspect-square" />

                    const isoDate = toISODate(date)
                    const isToday = isoDate === todayIso
                    const isJustAssigned = justAssigned === isoDate
                    const isAlreadyAssigned =
                      !isJustAssigned && assignedDates.has(isoDate)
                    // The label starts with the visible day number (WCAG 2.5.3).
                    const ariaLabel = [
                      `${date.getDate()} ${formatMonthYear(date, i18n.language)}`,
                      isToday ? t('mealPlan.today') : null,
                      isAlreadyAssigned ? t('a11y.alreadyPlanned') : null,
                    ]
                      .filter(Boolean)
                      .join(', ')

                    return (
                      <CalendarDayCell
                        key={i}
                        date={date}
                        isToday={isToday}
                        isJustAssigned={isJustAssigned}
                        isAlreadyAssigned={isAlreadyAssigned}
                        isLoading={entriesLoading}
                        disabled={addEntries.isPending}
                        ariaLabel={ariaLabel}
                        onSelect={handleSelectDate}
                      />
                    )
                  })}
                </div>
              ))}
            </div>
          </ModalBody>
        </ModalDialog>
      </ModalContainer>
    </Modal>
  )
}

export default AssignToMealPlanModal
