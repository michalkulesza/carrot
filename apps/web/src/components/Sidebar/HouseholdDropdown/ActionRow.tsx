import type { ComponentType } from 'react'
import { ITEM_CLASS } from './helpers'

interface ActionRowProps {
  Icon: ComponentType<{ size?: number; className?: string }>
  label: string
  onClick: () => void
}

const ActionRow = ({ Icon, label, onClick }: ActionRowProps) => (
  <button
    type="button"
    role="menuitem"
    onClick={onClick}
    className={ITEM_CLASS}
  >
    <Icon size={16} className="mx-[6px] shrink-0 text-ink-secondary" />
    <span className="font-semibold">{label}</span>
  </button>
)

export default ActionRow
