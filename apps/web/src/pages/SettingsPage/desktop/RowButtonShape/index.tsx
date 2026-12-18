import type { ReactNode } from 'react'

interface RowButtonShapeProps {
  children: ReactNode
  tone?: 'outline' | 'accent'
}

const TONE_CLASSES = {
  outline: 'border border-line bg-surface-raised text-ink',
  accent: 'bg-action text-action-foreground',
}

/** Inert, decorative twin of `RowButton` (same size and look) for skeletons: not a button, not focusable. */
const RowButtonShape = ({
  children,
  tone = 'outline',
}: RowButtonShapeProps) => (
  <span
    className={`inline-flex h-8 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-field px-3.5 text-meta font-bold ${TONE_CLASSES[tone]}`}
  >
    {children}
  </span>
)

export default RowButtonShape
