import type { Ref } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronDown } from 'react-feather'
import { useHousehold } from '../../context/HouseholdContext'
import Avatar from '../Avatar'
import { CONTEXT_MENU_TRIGGER_ATTRIBUTE } from '../ContextMenu'
import HouseholdMemberAvatars from './HouseholdMemberAvatars'
import { FOCUS_RING, HOVER_WASH, getFadeClass } from './styles'

// Clicking the open menu's own trigger must toggle it, not close it and reopen it.
const TRIGGER_PROPS = { [CONTEXT_MENU_TRIGGER_ATTRIBUTE]: '' }

interface HouseholdCardProps {
  folded: boolean
  expanded: boolean
  buttonRef: Ref<HTMLButtonElement>
  onOpen: () => void
}

const HouseholdCard = ({
  folded,
  expanded,
  buttonRef,
  onOpen,
}: HouseholdCardProps) => {
  const { t } = useTranslation()
  const { activeHousehold } = useHousehold()

  if (!activeHousehold) return null

  const { id, name, color } = activeHousehold
  const tooltip = folded ? name : undefined

  return (
    <button
      ref={buttonRef}
      type="button"
      {...TRIGGER_PROPS}
      aria-haspopup="menu"
      aria-expanded={expanded}
      onClick={onOpen}
      title={tooltip}
      aria-label={`${t('households.switchContext')}: ${name}`}
      className={`flex w-full items-center gap-2.5 overflow-hidden rounded-2xl bg-sidebar-card py-[5px] pl-[5px] pr-2.5 text-left shadow-sidebar-card ${HOVER_WASH} ${FOCUS_RING}`}
    >
      <Avatar name={name} color={color} size="lg" shape="square" decorative />
      <span
        aria-hidden={folded}
        className={`flex min-w-0 flex-1 flex-col gap-0.5 ${getFadeClass(folded)}`}
      >
        <span className="truncate text-sm font-bold text-sidebar-ink">
          {name}
        </span>
        <HouseholdMemberAvatars householdId={id} />
      </span>
      <ChevronDown
        size={16}
        aria-hidden="true"
        className={`shrink-0 text-sidebar-icon ${getFadeClass(folded)}`}
      />
    </button>
  )
}

export default HouseholdCard
