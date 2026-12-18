import { useCallback, useEffect, useRef, useState } from 'react'
import { Alert } from 'react-native'
import { useTranslation } from 'react-i18next'
import { ApiError } from '@carrot/shared/api/errors'
import { errorMessageOr } from '@carrot/shared/api/errorMessage'
import { mobileClient } from '../../api/client'
import { useAuth } from '../../context/AuthContext'
import { usePrompt } from '../../context/DialogContext'
import { signInWithApple } from '../../utils/appleAuth'
import { useAppleSignInAvailable } from '../auth/useAppleSignInAvailable'

// Wrong password or code: the same pending login can be tried again without a new email.
const RETRYABLE_CODES = ['CURRENT_PASSWORD_INVALID', 'ACCOUNT_CODE_INVALID']
const EXPIRED_CODES = ['APPLE_PENDING_INVALID', 'ACCOUNT_CODE_EXPIRED']

type Reauth = NonNullable<Parameters<typeof mobileClient.connectPendingApple>[1]>

const errorCode = (error: unknown): string | null => (error instanceof ApiError ? (error.code ?? error.message) : null)

const askToRetry = (title: string, message: string, tryAgain: string, cancel: string): Promise<boolean> =>
  new Promise((resolve) => {
    Alert.alert(title, message, [
      { text: cancel, style: 'cancel', onPress: () => resolve(false) },
      { text: tryAgain, onPress: () => resolve(true) },
    ])
  })

export const useAppleConnect = () => {
  const { t } = useTranslation()
  const { user, refreshUser } = useAuth()
  const prompt = usePrompt()
  const available = useAppleSignInAvailable()
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)
  const mountedRef = useRef(true)
  const userIdRef = useRef<string | null>(null)
  userIdRef.current = user?.id ?? null
  const hasPassword = user?.has_password === true
  const email = user?.email ?? ''

  useEffect(() => {
    mountedRef.current = true

    return () => {
      mountedRef.current = false
    }
  }, [])

  const showFailure = useCallback(
    (error: unknown) => {
      const code = errorCode(error)
      const message =
        code === 'APPLE_PENDING_INVALID'
          ? t('settings.appleConnectExpired')
          : errorMessageOr(error, t, t('auth.appleLink.failed'))
      Alert.alert(t('common.somethingWentWrong'), message)
    },
    [t],
  )

  const askForProof = useCallback(async (): Promise<Reauth | null> => {
    const value = hasPassword
      ? await prompt({
          title: t('settings.applePasswordTitle'),
          message: t('settings.applePasswordMessage'),
          secure: true,
          autoCapitalize: 'none',
          textContentType: 'password',
        })
      : await prompt({
          title: t('settings.appleCodeTitle'),
          message: t('settings.appleCodeMessage', { email }),
          keyboardType: 'number-pad',
          autoCapitalize: 'none',
          textContentType: 'oneTimeCode',
        })
    if (value === null) return null

    return hasPassword ? { currentPassword: value } : { code: value.trim() }
  }, [email, hasPassword, prompt, t])

  const connectPending = useCallback(
    async (pendingToken: string, isCurrent: () => boolean): Promise<boolean> => {
      for (;;) {
        const reauth = await askForProof()
        if (!reauth || !isCurrent()) return false

        try {
          await mobileClient.connectPendingApple(pendingToken, reauth)

          return true
        } catch (e) {
          if (!isCurrent()) return false

          const code = errorCode(e)
          if (code && RETRYABLE_CODES.includes(code)) {
            const message = errorMessageOr(e, t, t('auth.appleLink.failed'))
            const again = await askToRetry(t('common.somethingWentWrong'), message, t('common.tryAgain'), t('common.cancel'))
            if (!again || !isCurrent()) return false

            continue
          }
          if (code && EXPIRED_CODES.includes(code)) {
            Alert.alert(t('common.somethingWentWrong'), t(code === 'ACCOUNT_CODE_EXPIRED' ? 'auth.codeExpired' : 'settings.appleConnectExpired'))

            return false
          }
          showFailure(e)

          return false
        }
      }
    },
    [askForProof, showFailure, t],
  )

  const connect = useCallback(async () => {
    if (busyRef.current) return

    busyRef.current = true
    setBusy(true)
    const startedFor = userIdRef.current
    // Stop everything once this screen is gone or the account changed: the result no longer belongs here.
    const isCurrent = () => mountedRef.current && userIdRef.current === startedFor

    try {
      const apple = await signInWithApple()
      const result = await mobileClient.connectApple({
        identity_token: apple.identityToken,
        nonce: apple.nonce,
        authorization_code: apple.authorizationCode,
      })
      if (!isCurrent()) return

      let connected = result.status === 'connected'
      if (result.status === 'reauth_required') {
        if (!hasPassword) await mobileClient.requestAccountCode('apple_link')
        if (!isCurrent()) return

        connected = await connectPending(result.pendingToken, isCurrent)
      }
      if (!connected || !isCurrent()) return

      await refreshUser()
      if (isCurrent()) Alert.alert(t('auth.appleLink.success'))
    } catch (e) {
      if ((e as { code?: string }).code === 'ERR_REQUEST_CANCELED' || !isCurrent()) return

      showFailure(e)
    } finally {
      busyRef.current = false
      if (mountedRef.current) setBusy(false)
    }
  }, [connectPending, hasPassword, refreshUser, showFailure, t])

  return { available, isConnected: user?.apple_account === true, busy, connect }
}
