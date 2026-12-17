import { errorMessage } from '@carrot/shared/api/errorMessage'
import {
  type FormEvent,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react'
import { useNavigate } from 'react-router-dom'
import { Trans, useTranslation } from 'react-i18next'
import { useAuth } from '../context/useAuth'
import SignupProgress from '../components/Auth/SignupProgress'
import AuthHeading from '../components/Auth/AuthHeading'
import AuthTextField from '../components/Auth/AuthTextField'
import AuthError from '../components/Auth/AuthError'
import AuthSubmitButton from '../components/Auth/AuthSubmitButton'
import NewTabNotice from '../components/NewTabNotice'
import { FOCUS_RING } from '../utils/focusRing'
import { PRIVACY_POLICY_URL } from '../utils/links'

const getEmailLocalPart = (email: string | null) => email?.split('@')[0] ?? ''

const CompleteProfilePage = () => {
  const {
    signupEmail,
    signupToken,
    completeSignup,
    loading: authLoading,
  } = useAuth()
  const { t } = useTranslation()
  const navigate = useNavigate()

  const [nickname, setNickname] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const submitInProgressRef = useRef(false)
  const leavingRef = useRef(false)
  const legalNoticeId = useId()

  const trimmedNickname = nickname.trim()
  const shownName = trimmedNickname || getEmailLocalPart(signupEmail)

  useEffect(() => {
    // Signup state is restored from storage after the first render; until then there is no token yet.
    if (authLoading || leavingRef.current) return
    if (!signupToken) navigate('/register', { replace: true })
  }, [authLoading, signupToken, navigate])

  const handleSubmit = useCallback(
    async (e: FormEvent) => {
      e.preventDefault()
      if (authLoading || submitInProgressRef.current) return

      submitInProgressRef.current = true
      setError(null)
      setLoading(true)

      try {
        // completeSignup clears signupToken, which would bounce to /register before navigating home.
        leavingRef.current = true
        await completeSignup(trimmedNickname || undefined)
        navigate('/', { replace: true })
      } catch (err) {
        leavingRef.current = false
        setError(errorMessage(err, t, 'auth.completeProfileError'))
      } finally {
        setLoading(false)
        submitInProgressRef.current = false
      }
    },
    [authLoading, completeSignup, trimmedNickname, navigate, t]
  )

  return (
    <>
      <SignupProgress step={3} />

      <AuthHeading
        title={t('auth.completeProfileTitle')}
        subtitle={t('auth.completeProfileSubtitle')}
      />

      <form onSubmit={handleSubmit} className="flex flex-col gap-4.5">
        <div className="flex flex-col gap-3.5">
          <AuthTextField
            id="nickname"
            type="text"
            label={t('auth.nickname')}
            labelAside={t('auth.optional')}
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            autoComplete="nickname"
            placeholder={t('auth.nicknamePlaceholder')}
            readOnly={loading}
            className="read-only:opacity-60"
          >
            <div className="flex items-center gap-2 text-meta font-semibold text-ink-tertiary">
              <span
                aria-hidden="true"
                className="flex h-5.5 w-5.5 shrink-0 items-center justify-center rounded-full bg-action text-label font-extrabold text-action-foreground"
              >
                {shownName.charAt(0).toUpperCase()}
              </span>
              <span className="min-w-0">
                <Trans
                  i18nKey="auth.shownAs"
                  values={{ name: shownName }}
                  components={{ bold: <b className="text-ink-body" /> }}
                />
              </span>
            </div>
          </AuthTextField>
        </div>

        <AuthError message={error} />

        <AuthSubmitButton variant="ready" isBusy={loading}>
          {loading ? t('auth.creating') : t('auth.createAccount')}
        </AuthSubmitButton>
      </form>

      <p className="text-center text-xs font-semibold leading-normal text-ink-tertiary">
        <Trans
          i18nKey="onboarding.welcome.legal"
          components={{
            policy: (
              // Trans injects the link text as children.
              // eslint-disable-next-line jsx-a11y/anchor-has-content, jsx-a11y/control-has-associated-label
              <a
                href={PRIVACY_POLICY_URL}
                target="_blank"
                rel="noopener noreferrer"
                aria-describedby={legalNoticeId}
                className={`cursor-pointer underline transition-colors hover:text-ink-body motion-reduce:transition-none ${FOCUS_RING}`}
              />
            ),
          }}
        />
        <NewTabNotice id={legalNoticeId} />
      </p>
    </>
  )
}

export default CompleteProfilePage
