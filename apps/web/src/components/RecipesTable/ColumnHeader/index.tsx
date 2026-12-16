import { useCallback } from 'react'
import { ChevronDown, ChevronUp } from 'react-feather'
import type { SortDirection } from '@carrot/shared/taxonomy'
import { FOCUS_RING } from '../../../utils/focusRing'
import { getAriaSort } from '../helpers'

interface ColumnHeaderProps {
  label: string
  /** Set for sortable columns: the active direction, or null when another column is sorted. */
  sort?: SortDirection | null
  onSort?: () => void
}

const HEADER_TEXT_CLASS =
  'whitespace-nowrap text-[11.5px] font-bold uppercase tracking-[.08em]'
const BUTTON_CLASS = `-ml-1.5 inline-flex min-h-6 cursor-pointer items-center gap-1 rounded-md px-1.5 py-1 transition-colors motion-reduce:transition-none hover:bg-control hover:text-ink focus-visible:bg-control focus-visible:text-ink ${FOCUS_RING} ${HEADER_TEXT_CLASS}`

// A table column header; sortable ones wrap a button and report their state with `aria-sort`.
const ColumnHeader = ({ label, sort, onSort }: ColumnHeaderProps) => {
  const handleClick = useCallback(() => onSort?.(), [onSort])

  if (sort === undefined || !onSort)
    return (
      <div
        role="columnheader"
        className={`${HEADER_TEXT_CLASS} text-ink-tertiary`}
      >
        {label}
      </div>
    )

  const active = sort !== null
  const Chevron = sort === 'desc' ? ChevronDown : ChevronUp

  return (
    <div role="columnheader" aria-sort={getAriaSort(sort)}>
      <button
        type="button"
        onClick={handleClick}
        className={`${BUTTON_CLASS} ${active ? 'text-ink' : 'text-ink-tertiary'}`}
      >
        {label}
        {active && <Chevron size={12} strokeWidth={3} aria-hidden="true" />}
      </button>
    </div>
  )
}

export default ColumnHeader
