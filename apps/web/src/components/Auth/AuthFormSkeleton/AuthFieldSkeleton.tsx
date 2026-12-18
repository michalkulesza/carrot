import type { ReactNode } from 'react'

interface AuthFieldSkeletonProps {
  label: string
  /** Muted text beside the label, e.g. "Optional". */
  aside?: string
  /** Placeholder under the input. */
  footer?: ReactNode
}

/** An empty text field under its (known) label, sized like AuthTextField. */
const AuthFieldSkeleton = ({
  label,
  aside,
  footer,
}: AuthFieldSkeletonProps) => (
  <div className="flex flex-col gap-1.5">
    <div className="flex items-baseline justify-between">
      <span className="text-sm font-bold text-ink">{label}</span>
      {aside && (
        <span className="text-meta font-semibold text-ink-tertiary">
          {aside}
        </span>
      )}
    </div>
    <span className="block h-(--size-control) w-full rounded-xl border-[1.5px] border-input-border bg-surface-raised lg:h-12" />
    {footer}
  </div>
)

export default AuthFieldSkeleton
