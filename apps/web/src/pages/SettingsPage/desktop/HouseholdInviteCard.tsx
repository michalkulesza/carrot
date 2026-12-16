import { useCallback, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@heroui/react'
import type { HouseholdOut } from '@carrot/shared/types'
import { inviteUser, rotateInviteCode } from '../../../api/client'
import ContextMenuIcon from '../../../components/ContextMenu/ContextMenuIcon'
import SegmentedControl, {
  type SegmentedControlOption,
} from '../../../components/SegmentedControl'
import { useHousehold } from '../../../context/HouseholdContext'
import { ICON_COPY, ICON_REFRESH, ICON_SHARE } from './icons'
import RowButton from './RowButton'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

type InviteTab = 'link' | 'email'

interface HouseholdInviteCardProps {
  household: HouseholdOut
  isAdmin: boolean
}

const HouseholdInviteCard = ({
  household,
  isAdmin,
}: HouseholdInviteCardProps) => {
  const { t } = useTranslation()
  const { refetchHouseholds } = useHousehold()
  const [tab, setTab] = useState<InviteTab>('link')
  const [email, setEmail] = useState('')
  const [sending, setSending] = useState(false)
  const [rotating, setRotating] = useState(false)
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
      /* clipboard permission denied */
    }
  }, [household.invite_code, t])

  const handleShare = useCallback(async () => {
    const message = t('settings.shareCodeMessage', {
      code: household.invite_code,
    })
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ text: message })
      } catch {
        /* share sheet dismissed */
      }

      return
    }
    try {
      await navigator.clipboard.writeText(message)
      toast.success(t('settings.codeCopied'), { timeout: 2000 })
    } catch {
      /* clipboard permission denied */
    }
  }, [household.invite_code, t])

  const handleRotate = useCallback(async () => {
    if (rotatingRef.current) return

    rotatingRef.current = true
    setRotating(true)
    try {
      await rotateInviteCode(household.id)
      refetchHouseholds()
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

  const handleSend = useCallback(async () => {
    if (!emailValid || sendingRef.current) return

    sendingRef.current = true
    setSending(true)
    try {
      await inviteUser(household.id, trimmedEmail)
      toast.success(t('settings.inviteSentTo', { email: trimmedEmail }), {
        timeout: 3000,
      })
      setEmail('')
    } catch (e) {
      toast.danger(
        e instanceof Error ? e.message : t('settings.invitationFailed'),
        { timeout: 3000 }
      )
    } finally {
      sendingRef.current = false
      setSending(false)
    }
  }, [household.id, emailValid, trimmedEmail, t])

  return (
    <section className="flex flex-col gap-2.5">
      <h2 className="px-1 text-label-lg font-extrabold uppercase tracking-caps text-ink-tertiary">
        {t('settings.inviteSomeone')}
      </h2>
      <div className="flex flex-col gap-4 rounded-card border border-line bg-surface-raised p-5 shadow-segment">
        <p className="text-meta-lg text-ink-secondary">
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
          <div className="flex flex-col gap-3">
            <div
              className="rounded-2xl bg-control px-4 py-4 text-center font-mono text-display font-bold tracking-brand text-ink"
              aria-label={t('settings.inviteCode')}
            >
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
              {isAdmin && (
                <RowButton
                  onClick={handleRotate}
                  disabled={rotating}
                  className="ml-auto"
                >
                  <ContextMenuIcon path={ICON_REFRESH} size={14} />
                  {t('settingsPage.household.newCode')}
                </RowButton>
              )}
            </div>
            {isAdmin && (
              <p className="text-caption-lg text-ink-tertiary">
                {t('settings.regenerateHint')}
              </p>
            )}
          </div>
        ) : (
          <div className="flex gap-2">
            <input
              type="email"
              aria-label={t('settings.inviteByEmail')}
              placeholder={t('settings.inviteEmailPlaceholder')}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleSend()
              }}
              className="h-10 min-w-0 flex-1 rounded-field border border-input-border bg-surface-raised px-3 text-sm text-ink placeholder:text-ink-placeholder focus:outline-none focus:ring-2 focus:ring-action/30"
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
        )}
      </div>
    </section>
  )
}

export default HouseholdInviteCard
