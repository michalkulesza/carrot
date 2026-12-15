import { useCallback, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { isOptimisticEntry } from '@carrot/shared/hooks/useMealPlanMutations'
import type { MealPlanEntry } from '@carrot/shared/types'
import AddToListPopover from '../../../components/AddToListPopover'
import { ADD_TO_LIST_TRIGGER_ATTRIBUTE } from '../../../components/AddToListPopover/usePopoverBehavior'
import { toAnchor } from '../../../components/ContextMenu/helpers'
import type { ContextMenuAnchor } from '../../../components/ContextMenu/types'
import DishThumb from '../../MealPlanPage/DishThumb'
import { entryTitle } from '../../MealPlanPage/dishEntry'
import { formatDayLabel } from '../../MealPlanPage/helpers'

interface MealRowProps {
  entry: MealPlanEntry
  isToday: boolean
  locale: string
  onToggleShopped: (entry: MealPlanEntry) => void
}

const MealRow = ({ entry, isToday, locale, onToggleShopped }: MealRowProps) => {
  const { t } = useTranslation()
  const addRef = useRef<HTMLButtonElement>(null)
  const [anchor, setAnchor] = useState<ContextMenuAnchor | null>(null)
  const title = entryTitle(entry)
  const isShopped = Boolean(entry.shopped_at)
  const isSaving = isOptimisticEntry(entry)
  const dayLabel = formatDayLabel(entry.date, locale)
  const subLine = isToday
    ? `${dayLabel} · ${t('shoppingList.mealsTonight')}`
    : dayLabel

  const closePopover = useCallback(() => setAnchor(null), [])
  const handleToggleAdd = () => {
    if (!addRef.current) return

    const next = toAnchor(addRef.current.getBoundingClientRect())
    setAnchor((current) => (current ? null : next))
  }

  return (
    <li
      className={`flex items-center gap-2.5 rounded-xl px-1.5 py-1.5 transition-opacity ${
        isShopped ? 'opacity-55' : ''
      }`}
    >
      <button
        type="button"
        role="checkbox"
        aria-checked={isShopped}
        aria-label={t('shoppingList.mealGotEverything', { name: title })}
        disabled={isSaving}
        onClick={() => onToggleShopped(entry)}
        className={`flex h-[22px] w-[22px] shrink-0 cursor-pointer items-center justify-center rounded-md border-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action disabled:cursor-default disabled:opacity-50 motion-reduce:transition-none ${
          isShopped
            ? 'border-success-check bg-success-check text-white'
            : 'border-line-strong bg-surface-raised hover:border-success-check'
        }`}
      >
        {isShopped && (
          <svg
            aria-hidden="true"
            width="12"
            height="12"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="m5 12 5 5 9-10" />
          </svg>
        )}
      </button>
      <DishThumb entry={entry} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span
          className={`truncate text-sm font-bold text-ink ${
            isShopped ? 'line-through' : ''
          }`}
        >
          {title}
        </span>
        <span className="truncate text-xs text-ink-secondary">{subLine}</span>
      </span>
      {entry.recipe && (
        <>
          <button
            ref={addRef}
            type="button"
            {...{ [ADD_TO_LIST_TRIGGER_ATTRIBUTE]: '' }}
            aria-haspopup="dialog"
            aria-expanded={anchor !== null}
            disabled={isSaving}
            onClick={handleToggleAdd}
            className="flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-[10px] bg-control px-2.5 text-[13px] font-bold text-ink transition-colors hover:bg-control-hover focus-visible:outline-2 focus-visible:outline-action disabled:cursor-default disabled:opacity-50 disabled:hover:bg-control motion-reduce:transition-none"
          >
            <svg
              aria-hidden="true"
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4zM3 6h18M16 10a4 4 0 0 1-8 0" />
            </svg>
            {t('shoppingList.mealsAdd')}
          </button>
          {anchor && (
            <AddToListPopover
              recipeId={entry.recipe.id}
              initialRecipe={entry.recipe}
              contextLabel={dayLabel}
              anchor={anchor}
              onClose={closePopover}
            />
          )}
        </>
      )}
    </li>
  )
}

export default MealRow
