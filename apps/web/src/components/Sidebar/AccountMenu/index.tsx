import { AnimatePresence } from 'framer-motion'
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type RefObject,
} from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { LogOut, Settings, User } from 'react-feather'
import { useMembers } from '@carrot/shared/hooks/useMembers'
import { useAuth } from '../../../context/AuthContext'
import { useHousehold } from '../../../context/HouseholdContext'
import LogoutConfirmModal from '../../../pages/SettingsPage/LogoutConfirmModal'
import PopupSurface from '../../PopupSurface'
import ControlRow from './ControlRow'
import ThemePicker from './ThemePicker'
import UnitsPicker from './UnitsPicker'
import {
  ITEM_CLASS,
  POPOVER_WIDTH,
  getMenuFocusTargets,
  getPopoverPosition,
  isInRadioGroup,
} from './helpers'

interface AccountMenuProps {
  open: boolean
  folded: boolean
  anchorRef: RefObject<HTMLButtonElement | null>
  onClose: () => void
}

const VERTICAL_ARROWS = ['ArrowUp', 'ArrowDown']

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
  const [position, setPosition] = useState({ bottom: 0, left: 0, maxHeight: 0 })
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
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

  const closeAndRestoreFocus = useCallback(() => {
    onClose()
    anchorRef.current?.focus()
  }, [onClose, anchorRef])

  const handleProfile = useCallback(() => {
    onClose()
    navigate('/settings#profile')
  }, [onClose, navigate])

  const handleSettings = useCallback(() => {
    onClose()
    navigate('/settings')
  }, [onClose, navigate])

  const handleSignOut = useCallback(() => {
    onClose()
    setLogoutConfirmOpen(true)
  }, [onClose])

  const handleLogoutClose = useCallback(() => setLogoutConfirmOpen(false), [])

  const handleLogoutConfirm = useCallback(async () => {
    if (loggingOutRef.current) return

    loggingOutRef.current = true
    setLogoutConfirmOpen(false)
    await logout()
  }, [logout])

  const handleKeyDownCapture = useCallback(
    (e: KeyboardEvent<HTMLDivElement>) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        closeAndRestoreFocus()

        return
      }

      if (e.key === 'Tab') {
        closeAndRestoreFocus()

        return
      }

      // Left/Right inside a segmented control belong to that control.
      if (isInRadioGroup(e.target) && !VERTICAL_ARROWS.includes(e.key)) return

      const items = getMenuFocusTargets(menuRef.current)
      if (items.length === 0) return

      const focused = document.activeElement as HTMLElement | null
      const current = items.findIndex(
        (item) => item === focused || item.parentElement?.contains(focused)
      )
      const lastIndex = items.length - 1
      const nextIndexByKey: Record<string, number> = {
        ArrowDown: current >= lastIndex ? 0 : current + 1,
        ArrowUp: current <= 0 ? lastIndex : current - 1,
        Home: 0,
        End: lastIndex,
      }
      const nextIndex = nextIndexByKey[e.key]
      if (nextIndex === undefined) return

      e.preventDefault()
      e.stopPropagation()
      items[nextIndex].focus()
    },
    [closeAndRestoreFocus]
  )

  const updatePosition = useCallback(() => {
    if (!anchorRef.current) return
    setPosition(getPopoverPosition(anchorRef.current.getBoundingClientRect()))
  }, [anchorRef])

  useLayoutEffect(() => {
    if (open) updatePosition()
  }, [open, folded, updatePosition])

  useEffect(() => {
    if (!open) return

    const [first] = getMenuFocusTargets(menuRef.current)
    ;(first ?? menuRef.current)?.focus()
  }, [open])

  useEffect(() => {
    if (!open) return

    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node
      if (menuRef.current?.contains(target)) return
      if (anchorRef.current?.contains(target)) return
      onClose()
    }
    document.addEventListener('pointerdown', handlePointerDown)
    window.addEventListener('resize', updatePosition)
    window.addEventListener('scroll', updatePosition, true)

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      window.removeEventListener('resize', updatePosition)
      window.removeEventListener('scroll', updatePosition, true)
    }
  }, [open, onClose, anchorRef, updatePosition])

  const menuStyle = {
    position: 'fixed' as const,
    bottom: position.bottom,
    left: position.left,
    maxHeight: position.maxHeight,
    overflowY: 'auto' as const,
    width: POPOVER_WIDTH,
    zIndex: 9999,
  }

  return (
    <>
      {createPortal(
        <AnimatePresence>
          {open && (
            <PopupSurface
              ref={menuRef}
              role="menu"
              tabIndex={-1}
              aria-label={t('nav.settings')}
              style={menuStyle}
              onKeyDownCapture={handleKeyDownCapture}
              className="rounded-[14px] border border-divider bg-surface-raised p-1.5 shadow-xl outline-none"
            >
              <div className="px-2 py-1.5">
                <p className="truncate text-sm font-bold text-ink">
                  {displayName}
                </p>
                {roleLine && (
                  <p className="truncate text-xs text-ink-secondary">
                    {roleLine}
                  </p>
                )}
              </div>
              <div role="separator" className="my-1.5 h-px bg-divider" />
              <button
                type="button"
                role="menuitem"
                onClick={handleProfile}
                className={ITEM_CLASS}
              >
                <User
                  size={16}
                  className="mx-[6px] shrink-0 text-ink-secondary"
                />
                <span className="font-semibold">{t('account.profile')}</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={handleSettings}
                className={ITEM_CLASS}
              >
                <Settings
                  size={16}
                  className="mx-[6px] shrink-0 text-ink-secondary"
                />
                <span className="font-semibold">{t('nav.settings')}</span>
              </button>
              <div role="separator" className="my-1.5 h-px bg-divider" />
              <ControlRow label={t('settings.look')}>
                <ThemePicker />
              </ControlRow>
              <ControlRow label={t('account.units')}>
                <UnitsPicker />
              </ControlRow>
              <div role="separator" className="my-1.5 h-px bg-divider" />
              <button
                type="button"
                role="menuitem"
                onClick={handleSignOut}
                className={ITEM_CLASS}
              >
                <LogOut
                  size={16}
                  className="mx-[6px] shrink-0 text-ink-secondary"
                />
                <span className="font-semibold">{t('settings.logOut')}</span>
              </button>
            </PopupSurface>
          )}
        </AnimatePresence>,
        document.body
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
