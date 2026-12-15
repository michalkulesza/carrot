import type { ReactNode } from 'react'

interface SettingsSectionProps {
  id?: string
  label?: string
  children: ReactNode
}

/** A small-caps label above a card. The id doubles as a `/settings#id` anchor. */
const SettingsSection = ({ id, label, children }: SettingsSectionProps) => (
  <section
    id={id}
    tabIndex={id ? -1 : undefined}
    className="flex scroll-mt-6 flex-col gap-2.5 focus:outline-none"
  >
    {label && (
      <h2 className="px-1 text-[11.5px] font-extrabold uppercase tracking-[0.08em] text-ink-tertiary">
        {label}
      </h2>
    )}
    {children}
  </section>
)

export default SettingsSection
