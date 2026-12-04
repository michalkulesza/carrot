import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Settings } from 'react-feather'
import { useAuth } from '../../context/AuthContext'
import { getInitials } from '@carrot/shared/utils/initials'
import { FOCUS_RING, getFadeClass } from './styles'

interface SidebarUserRowProps {
  folded: boolean
}

const SidebarUserRow = ({ folded }: SidebarUserRowProps) => {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { user } = useAuth()

  if (!user) return null

  const displayName = user.nickname ?? user.email.split('@')[0]
  const openSettings = () => navigate('/settings')

  return (
    <div className="flex items-center gap-2.5 overflow-hidden px-1">
      <span
        title={folded ? displayName : undefined}
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-action text-[13px] font-bold text-action-foreground"
      >
        {getInitials(displayName)}
      </span>
      <span
        aria-hidden={folded}
        className={`min-w-0 flex-1 truncate text-[13px] font-semibold text-sidebar-ink ${getFadeClass(folded)}`}
      >
        {displayName}
      </span>
      <button
        type="button"
        onClick={openSettings}
        aria-label={t('nav.settings')}
        tabIndex={folded ? -1 : undefined}
        className={`flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-[9px] text-sidebar-icon transition-colors hover:bg-sidebar-hover ${getFadeClass(folded)} ${folded ? 'pointer-events-none' : ''} ${FOCUS_RING}`}
      >
        <Settings size={17} />
      </button>
    </div>
  )
}

export default SidebarUserRow
