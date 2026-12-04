import { useTranslation } from 'react-i18next'
import { ChevronDown } from 'react-feather'
import { useHousehold } from '../../context/HouseholdContext'
import { getInitials } from '@carrot/shared/utils/initials'
import HouseholdMemberAvatars from './HouseholdMemberAvatars'
import { FOCUS_RING, getFadeClass } from './styles'

interface HouseholdCardProps {
  folded: boolean
  onOpen: () => void
}

const HouseholdCard = ({ folded, onOpen }: HouseholdCardProps) => {
  const { t } = useTranslation()
  const { activeHousehold } = useHousehold()

  if (!activeHousehold) return null

  const { id, name, color } = activeHousehold
  const tooltip = folded ? name : undefined

  return (
    <button
      type="button"
      onClick={onOpen}
      title={tooltip}
      aria-label={`${t('households.switchContext')}: ${name}`}
      className={`flex w-full items-center gap-2.5 overflow-hidden rounded-2xl bg-sidebar-card py-[5px] pl-[5px] pr-2.5 text-left shadow-sidebar-card ${FOCUS_RING}`}
    >
      <span
        className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[10px] text-xs font-extrabold text-white"
        style={{ backgroundColor: color }}
      >
        {getInitials(name)}
      </span>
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
