import type { ComponentType } from 'react'
import { FOCUS_RING } from '../styles'

interface FoldedActivityButtonProps {
  label: string
  count: number
  Icon: ComponentType<{ size?: number; className?: string }>
  onClick?: () => void
}

const BASE =
  'relative flex h-11 w-full items-center justify-center rounded-xl border border-line bg-surface-raised text-ink shadow-sidebar-card'

const INTERACTIVE =
  'cursor-pointer transition-colors motion-reduce:transition-none hover:bg-control'

const FoldedActivityButton = ({
  label,
  count,
  Icon,
  onClick,
}: FoldedActivityButtonProps) => {
  const content = (
    <>
      <Icon size={18} className="text-action" />
      <span
        aria-hidden="true"
        className="absolute -right-1 -top-1 min-w-4 rounded-full bg-action px-1 text-center text-[10px] font-bold leading-4 text-action-foreground"
      >
        {count}
      </span>
    </>
  )

  if (!onClick) {
    return (
      <div role="status" aria-label={label} title={label} className={BASE}>
        {content}
      </div>
    )
  }

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`${BASE} ${INTERACTIVE} ${FOCUS_RING}`}
    >
      {content}
    </button>
  )
}

export default FoldedActivityButton
