import { useCallback } from 'react'
import { ChevronDown, ChevronUp } from 'react-feather'
import type { SortDirection } from '@carrot/shared/taxonomy'

interface ColumnHeaderProps {
  label: string
  /** Set for sortable columns: the active direction, or null when another column is sorted. */
  sort?: SortDirection | null
  onSort?: () => void
}

const HEADER_TEXT_CLASS =
  'whitespace-nowrap text-[11.5px] font-bold uppercase tracking-[.08em]'
const BUTTON_CLASS = `-ml-1.5 inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-1 transition-colors motion-reduce:transition-none hover:bg-control hover:text-ink focus-visible:bg-control focus-visible:text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-action ${HEADER_TEXT_CLASS}`

const ColumnHeader = ({ label, sort, onSort }: ColumnHeaderProps) => {
  const handleClick = useCallback(() => onSort?.(), [onSort])

  if (sort === undefined || !onSort)
    return (
      <div className={`${HEADER_TEXT_CLASS} text-ink-tertiary`}>{label}</div>
    )

  const active = sort !== null
  const Chevron = sort === 'desc' ? ChevronDown : ChevronUp

  return (
    <div>
      <button
        type="button"
        onClick={handleClick}
        aria-pressed={active}
        className={`${BUTTON_CLASS} ${active ? 'text-ink' : 'text-ink-tertiary'}`}
      >
        {label}
        {active && <Chevron size={12} strokeWidth={3} aria-hidden="true" />}
      </button>
    </div>
  )
}

export default ColumnHeader
