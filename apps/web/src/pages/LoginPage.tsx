import { type FormEvent, useCallback, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ApiError, getRateLimitMessage } from '@carrot/shared/api/errors'
import { useAuth } from '../context/useAuth'
import AuthHeading from '../components/Auth/AuthHeading'
import AuthTextField from '../components/Auth/AuthTextField'
import PasswordToggle from '../components/Auth/PasswordToggle'
import AuthSubmitButton from '../components/Auth/AuthSubmitButton'
import AuthError from '../components/Auth/AuthError'
import OrDivider from '../components/Auth/OrDivider'
import GoogleSection from '../components/Auth/GoogleSection'
import AuthSwitchPrompt from '../components/Auth/AuthSwitchPrompt'
import { isSafeReturnPath } from '../routing/routeState'
import { wasSessionExpired } from '../utils/sessionExpired'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

type SignInMode = 'code' | 'password'

const LoginPage = () => {
  const { login, loginWithGoogle, requestSignupCode } = useAuth()
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const nextCandidate = searchParams.get('next')
  const nextPath = isSafeReturnPath(nextCandidate) ? nextCandidate : '/'
  const [mode, setMode] = useState<SignInMode>('code')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [emailError, setEmailError] = useState<string | null>(null)
  const [passwordError, setPasswordError] = useState<string | null>(null)
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [googleLoading, setGoogleLoading] = useState(false)
  const signInInProgressRef = useRef(false)
  const [sessionExpired] = useState(wasSessionExpired)
  const isSigningIn = loading || googleLoading

  const isCodeMode = mode === 'code'

  const handleCodeRequest = useCallback(async () => {
    if (signInInProgressRef.current) return

    const trimmedEmail = email.trim()
    if (!EMAIL_PATTERN.test(trimmedEmail)) {
      setEmailError(t('auth.emailInvalid'))

      return
    }

    signInInProgressRef.current = true
    setError(null)
    setEmailError(null)
    setLoading(true)

    try {
      await requestSignupCode(trimmedEmail)
      navigate('/verify', { state: { origin: 'login', next: nextPath } })
    } catch (err) {
      const rateLimit = getRateLimitMessage(err)
      setError(
        rateLimit ? t(rateLimit.key, rateLimit.params) : t('auth.genericError')
      )
    } finally {
      setLoading(false)
      signInInProgressRef.current = false
    }
  }, [email, requestSignupCode, navigate, nextPath, t])

  const handleSubmit = useCallback(
    async (e: FormEvent) => {
      e.preventDefault()
      if (isCodeMode) {
        await handleCodeRequest()

        return
      }
      if (signInInProgressRef.current) return

      if (!email || !password) {
        setEmailError(email ? null : t('auth.emailInvalid'))
        setPasswordError(password ? null : t('auth.passwordRequired'))

        return
      }

      signInInProgressRef.current = true
      setError(null)
      setEmailError(null)
      setPasswordError(null)
      setLoading(true)

      try {
        await login(email, password)
        navigate(nextPath, { replace: true })
      } catch (err) {
        const rateLimit = getRateLimitMessage(err)
        if (rateLimit) {
          setError(t(rateLimit.key, rateLimit.params))

          return
        }
        const code = err instanceof Error ? err.message : ''
        if (code === 'LOGIN_USER_NOT_VERIFIED') {
          setEmailError(t('auth.notVerifiedError'))

          return
        }
        setError(
          code === 'LOGIN_BAD_CREDENTIALS'
            ? t('auth.invalidCredentials')
            : t('auth.loginFailed')
        )
      } finally {
        setLoading(false)
        signInInProgressRef.current = false
      }
    },
    [
      isCodeMode,
      handleCodeRequest,
      email,
      password,
      login,
      navigate,
      nextPath,
      t,
    ]
  )

  const handleGoogleCredential = useCallback(
    async (idToken: string) => {
      if (signInInProgressRef.current) return

      signInInProgressRef.current = true
      setError(null)
      setGoogleLoading(true)

      try {
        await loginWithGoogle(idToken)
        navigate(nextPath, { replace: true })
      } catch (e) {
        setError(
          e instanceof ApiError && e.code === 'GOOGLE_DISCONNECTED'
            ? t('auth.googleDisconnectedError')
            : t('auth.googleSignInError')
        )
      } finally {
        setGoogleLoading(false)
        signInInProgressRef.current = false
      }
    },
    [loginWithGoogle, navigate, nextPath, t]
  )

  const handleGoogleError = useCallback(() => {
    setError(t('auth.googleSignInError'))
  }, [t])

  const toggleMode = useCallback(() => {
    if (signInInProgressRef.current) return

    setError(null)
    setEmailError(null)
    setPasswordError(null)
    setMode((current) => (current === 'code' ? 'password' : 'code'))
  }, [])

  return (
    <>
      <AuthHeading
        title={t('auth.welcomeBack')}
        subtitle={isCodeMode ? t('auth.codeLoginHint') : t('auth.tagline')}
      />

      <form onSubmit={handleSubmit} className="flex flex-col gap-4.5">
        <div className="flex flex-col gap-3.5">
          <AuthTextField
            id="email"
            type="email"
            label={t('auth.email')}
            value={email}
            onChange={(e) => {
              setEmail(e.target.value)
              setEmailError(null)
            }}
            autoComplete="email"
            placeholder="you@example.com"
            readOnly={isSigningIn}
            className="read-only:opacity-60"
            error={emailError}
          />
          {!isCodeMode && (
            <AuthTextField
              id="password"
              type={showPassword ? 'text' : 'password'}
              label={t('auth.password')}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value)
                setPasswordError(null)
              }}
              autoComplete="current-password"
              readOnly={isSigningIn}
              className="read-only:opacity-60"
              error={passwordError}
              trailing={
                <PasswordToggle
                  shown={showPassword}
                  onToggle={() => setShowPassword((current) => !current)}
                  disabled={isSigningIn}
                />
              }
              trailingSize="text"
            />
          )}
        </div>

        {sessionExpired && !error && (
          <p role="status" className="text-sm text-ink-secondary">
            {t('auth.sessionExpired')}
          </p>
        )}
        <AuthError message={error} />

        <AuthSubmitButton variant="ready" isBusy={isSigningIn}>
          {isCodeMode
            ? loading
              ? t('auth.sendingCode')
              : t('auth.emailMeCode')
            : isSigningIn
              ? t('auth.signingIn')
              : t('auth.signIn')}
        </AuthSubmitButton>

        <button
          type="button"
          onClick={toggleMode}
          aria-disabled={isSigningIn || undefined}
          className="cursor-pointer self-center rounded-md text-sm font-extrabold text-action-ink transition-colors hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action aria-disabled:cursor-default aria-disabled:no-underline motion-reduce:transition-none"
        >
          {isCodeMode ? t('auth.usePasswordInstead') : t('auth.useCodeInstead')}
        </button>
      </form>

      <OrDivider />

      <GoogleSection
        loading={isSigningIn}
        loadingLabel={t('auth.signingIn')}
        onCredential={handleGoogleCredential}
        onError={handleGoogleError}
      />

      <AuthSwitchPrompt
        prompt={t('auth.noAccount')}
        linkLabel={t('auth.createOne')}
        to="/register"
      />
    </>
  )
}

export default LoginPage
