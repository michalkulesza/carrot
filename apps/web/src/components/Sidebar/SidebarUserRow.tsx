import { useCallback, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Settings } from 'react-feather'
import { useAuth } from '../../context/AuthContext'
import { getInitials } from '@carrot/shared/utils/initials'
import { CONTEXT_MENU_TRIGGER_ATTRIBUTE } from '../ContextMenu'
import AccountMenu from './AccountMenu'
import { FOCUS_RING, HOVER_WASH, getFadeClass } from './styles'

// Clicking the open menu's own trigger must toggle it, not close it and reopen it.
const TRIGGER_PROPS = { [CONTEXT_MENU_TRIGGER_ATTRIBUTE]: '' }

interface SidebarUserRowProps {
  folded: boolean
}

const SidebarUserRow = ({ folded }: SidebarUserRowProps) => {
  const { t } = useTranslation()
  const { user } = useAuth()
  const [menuOpen, setMenuOpen] = useState(false)
  const avatarRef = useRef<HTMLButtonElement>(null)
  const cogRef = useRef<HTMLButtonElement>(null)
  const anchorRef = folded ? avatarRef : cogRef

  const toggleMenu = useCallback(() => setMenuOpen((open) => !open), [])
  const closeMenu = useCallback(() => setMenuOpen(false), [])

  if (!user) return null

  const displayName = user.nickname ?? user.email.split('@')[0]
  // Not "Settings": that is already the name of the sidebar link. Name the menu and its owner.
  const menuLabel = t('a11y.accountMenu', { name: displayName })

  return (
    <div className="flex items-center gap-2.5 overflow-hidden px-1">
      {/* Folded rail: the avatar is the only visible control, so it opens the menu. */}
      <button
        ref={avatarRef}
        type="button"
        onClick={toggleMenu}
        aria-label={menuLabel}
        {...TRIGGER_PROPS}
        aria-haspopup="menu"
        aria-expanded={folded && menuOpen}
        // Only one of the two triggers is live at a time; inert drops the other from the a11y tree.
        inert={!folded}
        title={folded ? displayName : undefined}
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-action text-[13px] font-bold text-action-foreground cursor-pointer transition-[filter] motion-reduce:transition-none hover:brightness-110 ${folded ? '' : 'pointer-events-none'} ${FOCUS_RING}`}
      >
        {getInitials(displayName)}
      </button>
      <span
        aria-hidden={folded}
        className={`min-w-0 flex-1 truncate text-[13px] font-semibold text-sidebar-ink ${getFadeClass(folded)}`}
      >
        {displayName}
      </span>
      <button
        ref={cogRef}
        type="button"
        onClick={toggleMenu}
        {...TRIGGER_PROPS}
        aria-haspopup="menu"
        aria-expanded={!folded && menuOpen}
        aria-label={menuLabel}
        inert={folded}
        className={`flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-[9px] text-sidebar-icon ${HOVER_WASH} hover:text-sidebar-ink ${getFadeClass(folded)} ${folded ? 'pointer-events-none' : ''} ${FOCUS_RING}`}
      >
        <Settings aria-hidden="true" size={17} />
      </button>
      <AccountMenu
        open={menuOpen}
        folded={folded}
        anchorRef={anchorRef}
        onClose={closeMenu}
      />
    </div>
  )
}

export default SidebarUserRow
