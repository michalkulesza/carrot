import { type FormEvent, useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { getRateLimitMessage } from '@carrot/shared/api/errors'
import { useAuth } from '../context/AuthContext'
import SignupProgress from '../components/Auth/SignupProgress'
import MailTile from '../components/Auth/MailTile'
import AuthHeading from '../components/Auth/AuthHeading'
import OtpInput from '../components/Auth/OtpInput'
import AuthError from '../components/Auth/AuthError'
import AuthSubmitButton from '../components/Auth/AuthSubmitButton'
import { useAnnounce } from '../hooks/useAnnounce'
import { FOCUS_RING } from '../utils/focusRing'
import { isSafeReturnPath } from '../routing/routeState'

const CODE_LENGTH = 6
const RESEND_COOLDOWN_MS = 60_000

const ERROR_KEYS: Record<string, string> = {
  SIGNUP_CODE_INVALID: 'auth.codeInvalid',
  SIGNUP_CODE_EXPIRED: 'auth.codeExpired',
  SIGNUP_CODE_TOO_MANY_ATTEMPTS: 'auth.codeTooManyAttempts',
}

interface VerifyRouteState {
  origin?: 'login'
  next?: string
}

const VerifyPage = () => {
  const {
    signupEmail,
    signupCodePending,
    verifySignupCode,
    requestSignupCode,
    clearPendingSignup,
    loading: authLoading,
  } = useAuth()
  const { t } = useTranslation()
  const announce = useAnnounce()
  const navigate = useNavigate()
  const routeState = useLocation().state as VerifyRouteState | null
  const fromLogin = routeState?.origin === 'login'
  const entryPath = fromLogin ? '/login' : '/register'
  const nextPath = isSafeReturnPath(routeState?.next ?? null)
    ? (routeState?.next ?? '/')
    : '/'

  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [codeError, setCodeError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [isVerified, setIsVerified] = useState(false)
  const [resendAvailableAt, setResendAvailableAt] = useState(() =>
    signupCodePending ? Date.now() : Date.now() + RESEND_COOLDOWN_MS
  )
  const [now, setNow] = useState(() => Date.now())
  const [resending, setResending] = useState(false)
  const verifyInProgressRef = useRef(false)
  const resendInProgressRef = useRef(false)
  const leavingRef = useRef(false)

  const secondsLeft = Math.max(0, Math.ceil((resendAvailableAt - now) / 1000))
  const isCodeComplete = code.length === CODE_LENGTH

  useEffect(() => {
    // Signup state is restored from storage after the first render; wait for it before redirecting.
    if (authLoading) return
    if (!signupEmail && !leavingRef.current) {
      navigate(entryPath, { replace: true })
    }
  }, [authLoading, signupEmail, entryPath, navigate])

  useEffect(() => {
    const intervalId = setInterval(() => {
      const current = Date.now()

      setNow(current)
      if (current >= resendAvailableAt) clearInterval(intervalId)
    }, 1000)

    return () => clearInterval(intervalId)
  }, [resendAvailableAt])

  const handleCodeChange = useCallback((value: string) => {
    setError(null)
    setCodeError(null)
    setCode(value)
  }, [])

  const handleVerify = useCallback(async () => {
    if (
      authLoading ||
      !signupEmail ||
      !isCodeComplete ||
      verifyInProgressRef.current
    )
      return

    verifyInProgressRef.current = true
    setError(null)
    setCodeError(null)
    setLoading(true)

    try {
      // Set before the call: a sign-in clears signupEmail, which must not bounce to /register.
      leavingRef.current = true
      const result = await verifySignupCode(signupEmail, code)
      setIsVerified(true)
      navigate(result === 'signed_in' ? nextPath : '/complete-profile', {
        replace: true,
      })
    } catch (err) {
      leavingRef.current = false
      const msg = err instanceof Error ? err.message : ''
      const rateLimit = getRateLimitMessage(err)
      // A wrong, expired or exhausted code belongs to the code field; a rate limit is general.
      if (rateLimit) setError(t(rateLimit.key, rateLimit.params))
      else setCodeError(t(ERROR_KEYS[msg] ?? 'auth.invalidCode'))
      setCode('')
    } finally {
      setLoading(false)
      verifyInProgressRef.current = false
    }
  }, [
    authLoading,
    signupEmail,
    isCodeComplete,
    code,
    verifySignupCode,
    navigate,
    nextPath,
    t,
  ])

  const handleSubmit = useCallback(
    (e: FormEvent) => {
      e.preventDefault()
      void handleVerify()
    },
    [handleVerify]
  )

  const handleResend = useCallback(async () => {
    if (!signupEmail || secondsLeft > 0 || resendInProgressRef.current) return

    resendInProgressRef.current = true
    setError(null)
    setCodeError(null)
    setResending(true)

    try {
      await requestSignupCode(signupEmail, { resend: true })
      setCode('')
      setNow(Date.now())
      setResendAvailableAt(Date.now() + RESEND_COOLDOWN_MS)
      announce(t('a11y.account.codeResent', { email: signupEmail }))
    } catch (err) {
      const rateLimit = getRateLimitMessage(err)
      setError(
        rateLimit
          ? t(rateLimit.key, rateLimit.params)
          : err instanceof Error && err.message
            ? err.message
            : t('auth.registrationError')
      )
    } finally {
      setResending(false)
      resendInProgressRef.current = false
    }
  }, [signupEmail, secondsLeft, requestSignupCode, announce, t])

  const handleChangeEmail = useCallback(() => {
    if (leavingRef.current || verifyInProgressRef.current) return

    leavingRef.current = true
    clearPendingSignup()
    navigate(entryPath, { replace: true })
  }, [clearPendingSignup, entryPath, navigate])

  const canResend = secondsLeft === 0 && !resending
  const otpState = isVerified ? 'verified' : 'default'

  let submitVariant: 'ready' | 'muted' | 'success' = 'muted'
  if (isVerified) submitVariant = 'success'
  else if (isCodeComplete) submitVariant = 'ready'

  return (
    <>
      {!fromLogin && <SignupProgress step={2} />}

      <MailTile />

      <AuthHeading
        title={t('auth.verifyTitle')}
        subtitle={
          signupCodePending
            ? t('auth.codeAlreadySent', { email: signupEmail ?? '' })
            : t('auth.codeSentTo')
        }
      >
        <div className="flex flex-wrap items-baseline gap-x-2 text-body leading-[1.45]">
          {!signupCodePending && (
            <b className="min-w-0 break-all font-extrabold text-ink">
              {signupEmail ?? ''}
            </b>
          )}
          <button
            type="button"
            onClick={handleChangeEmail}
            disabled={loading || isVerified}
            className={`cursor-pointer rounded-md font-extrabold text-action-ink hover:underline disabled:cursor-not-allowed disabled:opacity-50 disabled:no-underline ${FOCUS_RING}`}
          >
            {t('auth.useDifferentEmail')}
          </button>
        </div>
      </AuthHeading>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4.5">
        <OtpInput
          value={code}
          onChange={handleCodeChange}
          onSubmit={handleVerify}
          disabled={loading || isVerified}
          state={otpState}
          error={codeError}
        />

        <AuthError message={error} />

        <AuthSubmitButton variant={submitVariant} isBusy={loading}>
          {loading ? t('auth.verifying') : t('auth.verify')}
        </AuthSubmitButton>
      </form>

      <div className="flex items-center justify-between gap-3 text-sm font-semibold text-ink-tertiary">
        <span>{t('auth.checkSpam')}</span>
        <button
          type="button"
          onClick={handleResend}
          aria-disabled={!canResend}
          className={`rounded-md font-extrabold tabular-nums ${FOCUS_RING} ${
            canResend
              ? 'cursor-pointer text-action-ink hover:underline'
              : 'cursor-default text-ink-tertiary'
          }`}
        >
          {secondsLeft > 0
            ? t('auth.resendIn', { seconds: secondsLeft })
            : t('auth.resendCode')}
        </button>
      </div>
    </>
  )
}

export default VerifyPage
