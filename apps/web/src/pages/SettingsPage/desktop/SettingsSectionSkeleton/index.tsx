import type { ReactNode } from 'react'
import SettingsCard from '../SettingsCard'

interface SettingsSectionSkeletonProps {
  /** The real section label (known before the data). */
  label: string
  /** Rows of the card: real text with placeholder controls, or `SettingsRowSkeleton`. */
  children: ReactNode
}

/** Decorative twin of `SettingsSection` (the label is text, not a heading) around a card. */
const SettingsSectionSkeleton = ({
  label,
  children,
}: SettingsSectionSkeletonProps) => (
  <section className="flex flex-col gap-2.5">
    <p className="px-1 text-label font-extrabold uppercase tracking-caps text-ink-tertiary">
      {label}
    </p>
    <SettingsCard>{children}</SettingsCard>
  </section>
)

export default SettingsSectionSkeleton
