import { useCallback, useRef, useState } from 'react'
import { toast } from '@heroui/react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../../../context/useAuth'
import LogoutConfirmModal from '../LogoutConfirmModal'
import LogoutEverywhereDialog from '../LogoutEverywhereDialog'
import ChangeEmailModal from './ChangeEmailModal'
import ChangePasswordModal from './ChangePasswordModal'
import ConnectGoogleRow from './ConnectGoogleRow'
import DeleteAccountModal from './DeleteAccountModal'
import DisconnectGoogleModal from './DisconnectGoogleModal'
import {
  ICON_GLOBE,
  ICON_LOCK,
  ICON_LOGOUT,
  ICON_MAIL,
  ICON_TRASH,
} from './icons'
import RowButton from './RowButton'
import SettingsCard from './SettingsCard'
import SettingsRow from './SettingsRow'
import SettingsSection from './SettingsSection'

type OpenModal =
  | 'email'
  | 'password'
  | 'google'
  | 'logout'
  | 'logoutAll'
  | 'delete'
  | null

const AccountCard = () => {
  const { t, i18n } = useTranslation()
  const { user, logout } = useAuth()
  const [openModal, setOpenModal] = useState<OpenModal>(null)
  const [loggingOut, setLoggingOut] = useState(false)
  const loggingOutRef = useRef(false)
  const hasPassword = user?.has_password ?? false

  const close = useCallback(() => setOpenModal(null), [])

  const handleLogoutConfirm = useCallback(async () => {
    if (loggingOutRef.current) return

    loggingOutRef.current = true
    setOpenModal(null)
    setLoggingOut(true)
    try {
      await logout()
    } catch {
      toast.danger(t('settings.logoutFailed'), { timeout: 3000 })
      loggingOutRef.current = false
      setLoggingOut(false)
    }
  }, [logout, t])

  const passwordSub = hasPassword
    ? user?.password_changed_at
      ? t('settingsPage.account.passwordChangedOn', {
          date: new Date(user.password_changed_at + 'Z').toLocaleDateString(
            i18n.language,
            { year: 'numeric', month: 'long', day: 'numeric' }
          ),
        })
      : t('settingsPage.account.passwordIsSet')
    : t('settingsPage.account.passwordNotSet')

  return (
    <SettingsSection id="account" label={t('settings.account')}>
      <SettingsCard>
        <SettingsRow
          iconPath={ICON_MAIL}
          title={t('auth.email')}
          sub={user?.email}
          trailing={
            <RowButton
              onClick={() => setOpenModal('email')}
              ariaLabel={`${t('settingsPage.account.change')}: ${t('auth.email')}`}
            >
              {t('settingsPage.account.change')}
            </RowButton>
          }
        />
        <SettingsRow
          iconPath={ICON_LOCK}
          title={t('auth.password')}
          sub={passwordSub}
          trailing={
            <RowButton
              onClick={() => setOpenModal('password')}
              ariaLabel={`${
                hasPassword
                  ? t('settingsPage.account.change')
                  : t('settingsPage.account.setPassword')
              }: ${t('auth.password')}`}
            >
              {hasPassword
                ? t('settingsPage.account.change')
                : t('settingsPage.account.setPassword')}
            </RowButton>
          }
        />
        {user?.google_account && (
          <SettingsRow
            iconPath={ICON_GLOBE}
            title={t('settingsPage.account.signedInWithGoogle')}
            trailing={
              <RowButton onClick={() => setOpenModal('google')}>
                {t('settingsPage.account.disconnect')}
              </RowButton>
            }
          />
        )}
        {user && !user.google_account && <ConnectGoogleRow />}
        <SettingsRow
          iconPath={ICON_LOGOUT}
          title={t('settings.logOut')}
          sub={t('settingsPage.account.signedInAs', { email: user?.email })}
          trailing={
            <RowButton
              onClick={() => setOpenModal('logout')}
              disabled={loggingOut}
            >
              {loggingOut ? t('settings.loggingOut') : t('settings.logOut')}
            </RowButton>
          }
        />
        <SettingsRow
          iconPath={ICON_LOGOUT}
          title={t('settings.logOutEverywhere')}
          sub={t('settings.logOutEverywhereSub')}
          trailing={
            <RowButton onClick={() => setOpenModal('logoutAll')}>
              {t('settings.logOutEverywhereConfirm')}
            </RowButton>
          }
        />
        <SettingsRow
          tone="danger"
          iconPath={ICON_TRASH}
          title={t('settings.deleteAccount')}
          sub={t('settingsPage.account.deleteSub')}
          trailing={
            <RowButton tone="danger" onClick={() => setOpenModal('delete')}>
              {t('settings.deleteAccount')}
            </RowButton>
          }
        />
      </SettingsCard>

      <ChangeEmailModal isOpen={openModal === 'email'} onClose={close} />
      <ChangePasswordModal isOpen={openModal === 'password'} onClose={close} />
      <DisconnectGoogleModal isOpen={openModal === 'google'} onClose={close} />
      <DeleteAccountModal isOpen={openModal === 'delete'} onClose={close} />
      <LogoutEverywhereDialog
        isOpen={openModal === 'logoutAll'}
        onClose={close}
      />
      <LogoutConfirmModal
        isOpen={openModal === 'logout'}
        onClose={close}
        onConfirm={handleLogoutConfirm}
      />
    </SettingsSection>
  )
}

export default AccountCard
