import { useCallback, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@heroui/react'
import type { HouseholdOut } from '@carrot/shared/types'
import { getRateLimitMessage } from '@carrot/shared/api/errors'
import { inviteUser, rotateInviteCode } from '../../../api/client'
import ContextMenuIcon from '../../../components/ContextMenu/ContextMenuIcon'
import SegmentedControl, {
  type SegmentedControlOption,
} from '../../../components/SegmentedControl'
import ConfirmDialog from '../../../components/ConfirmDialog'
import Skeleton from '../../../components/Skeleton'
import SkeletonText from '../../../components/Skeleton/SkeletonText'
import { useHousehold } from '../../../context/useHousehold'
import { FIELD_FOCUS_RING } from '../../../utils/focusRing'
import { ICON_COPY, ICON_REFRESH, ICON_SHARE } from './icons'
import RowButton from './RowButton'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

type InviteTab = 'link' | 'email'

interface HouseholdInviteCardProps {
  household: HouseholdOut
  isAdmin: boolean
  /** The members (and so the admin role) are still loading: placeholders for the admin-only parts. */
  isAdminLoading: boolean
}

const HouseholdInviteCard = ({
  household,
  isAdmin,
  isAdminLoading,
}: HouseholdInviteCardProps) => {
  const { t } = useTranslation()
  const { refetchHouseholds } = useHousehold()
  const [tab, setTab] = useState<InviteTab>('link')
  const [email, setEmail] = useState('')
  const [sending, setSending] = useState(false)
  const [emailError, setEmailError] = useState<string | null>(null)
  const [rotating, setRotating] = useState(false)
  const [confirmRotate, setConfirmRotate] = useState(false)
  const sendingRef = useRef(false)
  const rotatingRef = useRef(false)
  const trimmedEmail = email.trim()
  const emailValid = EMAIL_PATTERN.test(trimmedEmail)

  const tabs = useMemo<SegmentedControlOption<InviteTab>[]>(
    () => [
      { value: 'link', label: t('settings.inviteTabLink') },
      { value: 'email', label: t('settings.inviteTabEmail') },
    ],
    [t]
  )

  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(household.invite_code)
      toast.success(t('settings.codeCopied'), { timeout: 2000 })
    } catch {
      toast.danger(t('a11y.account.copyFailed'))
    }
  }, [household.invite_code, t])

  const handleShare = useCallback(async () => {
    const message = t('settings.shareCodeMessage', {
      code: household.invite_code,
    })
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ text: message })
      } catch (e) {
        // A dismissed share sheet is not an error.
        if (!(e instanceof DOMException && e.name === 'AbortError'))
          toast.danger(t('a11y.account.copyFailed'))
      }

      return
    }
    try {
      await navigator.clipboard.writeText(message)
      toast.success(t('settings.codeCopied'), { timeout: 2000 })
    } catch {
      toast.danger(t('a11y.account.copyFailed'))
    }
  }, [household.invite_code, t])

  const handleRotate = useCallback(async () => {
    if (rotatingRef.current) return

    rotatingRef.current = true
    setRotating(true)
    try {
      await rotateInviteCode(household.id)
      refetchHouseholds()
      setConfirmRotate(false)
    } catch (e) {
      toast.danger(
        e instanceof Error ? e.message : t('settings.failedToSave'),
        {
          timeout: 3000,
        }
      )
    } finally {
      rotatingRef.current = false
      setRotating(false)
    }
  }, [household.id, refetchHouseholds, t])

  const handleOpenRotate = useCallback(() => setConfirmRotate(true), [])
  const handleCloseRotate = useCallback(() => setConfirmRotate(false), [])

  const handleSend = useCallback(async () => {
    if (!emailValid || sendingRef.current) return

    sendingRef.current = true
    setSending(true)
    setEmailError(null)
    try {
      await inviteUser(household.id, trimmedEmail)
      toast.success(t('settings.inviteSentTo', { email: trimmedEmail }), {
        timeout: 3000,
      })
      setEmail('')
    } catch (e) {
      const rateLimit = getRateLimitMessage(e)
      setEmailError(
        rateLimit
          ? t(rateLimit.key, rateLimit.params)
          : e instanceof Error
            ? e.message
            : t('settings.invitationFailed')
      )
    } finally {
      sendingRef.current = false
      setSending(false)
    }
  }, [household.id, emailValid, trimmedEmail, t])

  return (
    <section className="flex flex-col gap-2.5">
      <h2 className="px-1 text-label font-extrabold uppercase tracking-caps text-ink-tertiary">
        {t('settings.inviteSomeone')}
      </h2>
      <div className="flex flex-col gap-4 rounded-card border border-line bg-surface-raised p-5 shadow-segment">
        <p className="text-meta text-ink-secondary">
          {t('settings.inviteSomeoneDesc')}
        </p>
        <SegmentedControl
          ariaLabel={t('settings.inviteSomeone')}
          options={tabs}
          value={tab}
          onChange={setTab}
          className="w-fit"
        />
        {tab === 'link' ? (
          <div
            role="group"
            aria-label={t('settings.inviteTabLink')}
            className="flex flex-col gap-3"
          >
            <div className="rounded-2xl bg-control px-4 py-4 text-center font-mono text-display font-bold tracking-brand text-ink">
              <span className="sr-only">{t('settings.inviteCode')}: </span>
              {household.invite_code}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <RowButton onClick={handleCopy}>
                <ContextMenuIcon path={ICON_COPY} size={14} />
                {t('common.copy')}
              </RowButton>
              <RowButton onClick={handleShare}>
                <ContextMenuIcon path={ICON_SHARE} size={14} />
                {t('settings.share')}
              </RowButton>
              {isAdminLoading ? (
                <Skeleton className="ml-auto h-8 w-24 shrink-0 rounded-field" />
              ) : (
                isAdmin && (
                  <RowButton
                    onClick={handleOpenRotate}
                    disabled={rotating}
                    className="ml-auto"
                  >
                    <ContextMenuIcon path={ICON_REFRESH} size={14} />
                    {t('settingsPage.household.newCode')}
                  </RowButton>
                )
              )}
            </div>
            {isAdminLoading ? (
              <SkeletonText className="text-xs" width="w-2/3" />
            ) : (
              isAdmin && (
                <p className="text-xs text-ink-tertiary">
                  {t('settings.regenerateHint')}
                </p>
              )
            )}
          </div>
        ) : (
          <div
            role="group"
            aria-label={t('settings.inviteTabEmail')}
            className="flex flex-col gap-1.5"
          >
            <div className="flex gap-2">
              <input
                id="household-invite-email"
                type="email"
                aria-label={t('settings.inviteByEmail')}
                aria-invalid={emailError ? true : undefined}
                aria-describedby={
                  emailError ? 'household-invite-email-error' : undefined
                }
                placeholder={t('settings.inviteEmailPlaceholder')}
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value)
                  setEmailError(null)
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleSend()
                }}
                className={`h-10 min-w-0 flex-1 rounded-field border bg-surface-raised px-3 text-input md:text-sm text-ink placeholder:text-ink-tertiary ${FIELD_FOCUS_RING} ${emailError ? 'border-danger' : 'border-input-border'}`}
              />
              <RowButton
                tone="accent"
                onClick={handleSend}
                disabled={sending || !emailValid}
                className="h-10"
              >
                {t('settings.send')}
              </RowButton>
            </div>
            {emailError && (
              <p
                id="household-invite-email-error"
                role="alert"
                className="text-xs text-danger"
              >
                {emailError}
              </p>
            )}
          </div>
        )}
      </div>
      <ConfirmDialog
        isOpen={confirmRotate}
        title={t('settingsPage.household.rotateTitle')}
        body={t('settingsPage.household.rotateBody')}
        confirmLabel={t('settingsPage.household.newCode')}
        busy={rotating}
        onConfirm={handleRotate}
        onClose={handleCloseRotate}
      />
    </section>
  )
}

export default HouseholdInviteCard
