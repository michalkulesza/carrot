import { useCallback, useMemo, useRef, useState, type RefObject } from 'react'
import { toast } from '@heroui/react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { useMembers } from '@carrot/shared/hooks/useMembers'
import { getInitials } from '@carrot/shared/utils/initials'
import { useAuth } from '../../../context/AuthContext'
import { useHousehold } from '../../../context/HouseholdContext'
import LogoutConfirmModal from '../../../pages/SettingsPage/LogoutConfirmModal'
import ContextMenu from '../../ContextMenu'
import type { ContextMenuEntry } from '../../ContextMenu/types'
import {
  PROFILE_ICON_PATH,
  SETTINGS_ICON_PATH,
  SIGN_OUT_ICON_PATH,
} from '../Icons'
import { useMenuAnchor } from '../../ContextMenu/useMenuAnchor'
import { useAccountChoices } from './useAccountChoices'

interface AccountMenuProps {
  open: boolean
  folded: boolean
  anchorRef: RefObject<HTMLButtonElement | null>
  onClose: () => void
}

const MENU_WIDTH = 300

const AccountMenu = ({
  open,
  folded,
  anchorRef,
  onClose,
}: AccountMenuProps) => {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { user, logout } = useAuth()
  const { activeHousehold, activeHouseholdId } = useHousehold()
  const { members } = useMembers(activeHouseholdId)
  const { theme, units } = useAccountChoices()
  const measured = useMenuAnchor(open, folded, anchorRef)
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false)
  const loggingOutRef = useRef(false)

  const displayName = user?.nickname ?? user?.email.split('@')[0] ?? ''
  const role = members.find((member) => member.user_id === user?.id)?.role
  const roleLine = [
    role
      ? t(role === 'admin' ? 'account.roleAdmin' : 'account.roleMember')
      : null,
    activeHousehold?.name,
  ]
    .filter(Boolean)
    .join(' · ')

  const handleProfile = useCallback(
    () => navigate('/settings#profile'),
    [navigate]
  )
  const handleSettings = useCallback(() => navigate('/settings'), [navigate])
  const handleSignOut = useCallback(() => setLogoutConfirmOpen(true), [])
  const handleLogoutClose = useCallback(() => setLogoutConfirmOpen(false), [])

  const handleLogoutConfirm = useCallback(async () => {
    if (loggingOutRef.current) return

    loggingOutRef.current = true
    setLogoutConfirmOpen(false)
    try {
      await logout()
    } catch {
      toast.danger(t('settings.logoutFailed'), { timeout: 3000 })
      loggingOutRef.current = false
    }
  }, [logout, t])

  const items = useMemo<ContextMenuEntry[]>(
    () => [
      {
        id: 'header',
        label: displayName,
        subtitle: roleLine || undefined,
        inert: true,
        icon: (
          <span
            aria-hidden="true"
            className="flex size-7 items-center justify-center rounded-lg bg-action text-micro font-extrabold text-action-foreground"
          >
            {getInitials(displayName)}
          </span>
        ),
      },
      { id: 'separator-header', separator: true },
      {
        id: 'profile',
        label: t('account.profile'),
        iconPath: PROFILE_ICON_PATH,
        onSelect: handleProfile,
      },
      {
        id: 'settings',
        label: t('nav.settings'),
        iconPath: SETTINGS_ICON_PATH,
        onSelect: handleSettings,
      },
      theme,
      units,
      { id: 'separator-sign-out', separator: true },
      {
        id: 'sign-out',
        label: t('settings.logOut'),
        iconPath: SIGN_OUT_ICON_PATH,
        destructive: true,
        onSelect: handleSignOut,
      },
    ],
    [
      displayName,
      roleLine,
      t,
      theme,
      units,
      handleProfile,
      handleSettings,
      handleSignOut,
    ]
  )

  return (
    <>
      {measured && (
        <ContextMenu
          items={items}
          anchor={measured.anchor}
          ariaLabel={t('nav.settings')}
          width={MENU_WIDTH}
          placement="above-start"
          returnFocusTo={measured.trigger}
          onClose={onClose}
        />
      )}
      <LogoutConfirmModal
        isOpen={logoutConfirmOpen}
        onClose={handleLogoutClose}
        onConfirm={handleLogoutConfirm}
      />
    </>
  )
}

export default AccountMenu
