import type { ReactNode } from 'react'

interface SettingsCardProps {
  children: ReactNode
  className?: string
  /** `ul`: the card is a list and its children must be `li`. */
  as?: 'div' | 'ul'
}

/** White rounded card; its direct children are rows separated by a 1px divider. */
const SettingsCard = ({
  children,
  className = '',
  as: Tag = 'div',
}: SettingsCardProps) => (
  <Tag
    className={`overflow-hidden rounded-card border border-line bg-surface-raised shadow-segment [&>*+*]:border-t [&>*+*]:border-divider ${className}`}
  >
    {children}
  </Tag>
)

export default SettingsCard
