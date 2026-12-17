import { useCallback, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@heroui/react'
import { connectGoogle } from '../../../api/client'
import GoogleSignInButton from '../../../components/GoogleSignInButton'
import { useAuth } from '../../../context/useAuth'
import { accountErrorMessage } from './accountErrors'
import { ICON_GLOBE } from './icons'
import SettingsRow from './SettingsRow'

const BUTTON_WIDTH = 220

/** Links Google to the signed-in account (and lifts an earlier disconnect) via a Google sign-in. */
const ConnectGoogleRow = () => {
  const { t } = useTranslation()
  const { refreshUser } = useAuth()
  const [error, setError] = useState<string | null>(null)
  const busyRef = useRef(false)

  const handleCredential = useCallback(
    async (idToken: string) => {
      if (busyRef.current) return

      busyRef.current = true
      setError(null)
      try {
        await connectGoogle(idToken)
        await refreshUser()
        toast.success(t('settingsPage.account.googleConnected'), {
          timeout: 3000,
        })
      } catch (e) {
        setError(accountErrorMessage(e, t))
      } finally {
        busyRef.current = false
      }
    },
    [refreshUser, t]
  )

  const handleError = useCallback(() => {
    setError(t('auth.googleSignInError'))
  }, [t])

  return (
    <SettingsRow
      iconPath={ICON_GLOBE}
      title={t('settingsPage.account.connectGoogle')}
      sub={error ?? undefined}
      trailing={
        <GoogleSignInButton
          onCredential={handleCredential}
          onError={handleError}
          width={BUTTON_WIDTH}
        />
      }
    />
  )
}

export default ConnectGoogleRow
