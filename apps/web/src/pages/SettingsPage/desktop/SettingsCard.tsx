import type { ReactNode } from 'react'

interface SettingsCardProps {
  children: ReactNode
  className?: string
}

/** White rounded card; its direct children are rows separated by a 1px divider. */
const SettingsCard = ({ children, className = '' }: SettingsCardProps) => (
  <div
    className={`overflow-hidden rounded-[20px] border border-line bg-surface-raised shadow-segment [&>*+*]:border-t [&>*+*]:border-divider ${className}`}
  >
    {children}
  </div>
)

export default SettingsCard
