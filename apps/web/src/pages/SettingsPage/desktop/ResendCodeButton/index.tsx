import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@heroui/react'

/** Matches the server's per-account resend cooldown. */
const RESEND_COOLDOWN_MS = 60_000

interface ResendCodeButtonProps {
  /** `Date.now()` of the last successful send; 0 when none yet. */
  sentAt: number
  busy: boolean
  onResend: () => void
}

/** "Resend code" button that stays disabled, with a visible countdown, until the cooldown ends. */
const ResendCodeButton = ({
  sentAt,
  busy,
  onResend,
}: ResendCodeButtonProps) => {
  const { t } = useTranslation()
  const [now, setNow] = useState(() => Date.now())
  // A fresh send stamps `sentAt` with the current time, so use it to refresh `now` immediately.
  const [prevSentAt, setPrevSentAt] = useState(sentAt)
  if (sentAt !== prevSentAt) {
    setPrevSentAt(sentAt)
    setNow(Math.max(now, sentAt))
  }
  const secondsLeft = Math.max(
    0,
    Math.ceil((sentAt + RESEND_COOLDOWN_MS - now) / 1000)
  )
  const cooling = secondsLeft > 0

  useEffect(() => {
    const endsAt = sentAt + RESEND_COOLDOWN_MS
    if (Date.now() >= endsAt) return

    const intervalId = setInterval(() => {
      const current = Date.now()
      setNow(current)
      if (current >= endsAt) clearInterval(intervalId)
    }, 1000)

    return () => clearInterval(intervalId)
  }, [sentAt])

  return (
    <Button
      size="sm"
      variant="tertiary"
      className="self-start"
      onPress={onResend}
      isPending={busy}
      isDisabled={cooling}
    >
      {cooling
        ? t('auth.resendIn', { seconds: secondsLeft })
        : t('auth.resendCode')}
    </Button>
  )
}

export default ResendCodeButton
