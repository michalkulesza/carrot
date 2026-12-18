import { errorMessage } from '@carrot/shared/api/errorMessage'
import {
  useCallback,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react'
import { useTranslation } from 'react-i18next'
import { Button, toast } from '@heroui/react'
import gsap from 'gsap'
import { useGSAP } from '@gsap/react'
import type { InvitationOut } from '@carrot/shared/types'
import { useHouseholds } from '@carrot/shared/hooks/useHouseholds'
import { acceptInvitation } from '../api/client'
import { useAuth } from '../context/useAuth'
import { useHousehold } from '../context/useHousehold'
import CreateHouseholdModal from '../pages/SettingsPage/CreateHouseholdModal'
import { FIELD_FOCUS_RING } from '../utils/focusRing'
import HouseholdsLoadError from './HouseholdsLoadError'

gsap.registerPlugin(useGSAP)

const INVITE_CODE_PATTERN = /^[A-Z0-9]{8}$/i
const CODE_BOX_IDLE_COLORS = {
  backgroundColor: 'var(--color-surface-raised)',
  borderColor: 'var(--color-line)',
  backgroundImage: 'none',
}
const CODE_LABEL_VALID_COLOR = { color: 'var(--color-action-foreground)' }
const CODE_LABEL_IDLE_COLOR = { color: 'var(--color-ink-tertiary)' }
// Two soft radial highlights floating independently over a flat orange base —
// their positions are driven by CSS custom properties so GSAP can tween them.
const FLUID_GRADIENT =
  'radial-gradient(circle 200px at var(--gx1, 15%) var(--gy1, 25%), color-mix(in srgb, var(--color-action) 65%, var(--color-action-foreground)) 0%, transparent 70%),' +
  'radial-gradient(circle 220px at var(--gx2, 85%) var(--gy2, 75%), color-mix(in srgb, var(--color-action) 80%, var(--color-ink)) 0%, transparent 70%)'

// The ambient highlight drift is decoration: it runs for a few seconds, then holds still
// (WCAG 2.2.2), and not at all when the user prefers reduced motion.
const DRIFT_SECONDS = 5

// Builds (and returns) a timeline that morphs a box + its label between idle
// and "active" (orange) states, with two slow, independently-drifting radial
// highlights while active. useGSAP reverts everything this creates whenever
// `active` flips, so the drifting tweens are automatically killed on
// deactivation.
const buildGlowTimeline = (
  box: HTMLElement,
  label: HTMLElement | null,
  active: boolean,
  animate: boolean
) => {
  const tl = gsap.timeline({ defaults: { duration: 0.4, ease: 'power2.out' } })
  if (active) {
    tl.set(box, {
      backgroundColor: 'var(--color-action)',
      backgroundImage: FLUID_GRADIENT,
      '--gx1': '15%',
      '--gy1': '25%',
      '--gx2': '85%',
      '--gy2': '75%',
    })
    tl.to(box, { borderColor: 'var(--color-action)' }, 0)
    if (label) tl.to(label, CODE_LABEL_VALID_COLOR, 0)
    if (animate) {
      tl.fromTo(
        box,
        { scale: 1 },
        {
          scale: 1.02,
          duration: 0.18,
          ease: 'power2.out',
          yoyo: true,
          repeat: 1,
        },
        0
      )
      gsap.to(box, {
        '--gx1': '80%',
        '--gy1': '70%',
        duration: DRIFT_SECONDS,
        ease: 'sine.inOut',
      })
      gsap.to(box, {
        '--gx2': '20%',
        '--gy2': '20%',
        duration: DRIFT_SECONDS,
        ease: 'sine.inOut',
      })
    }
  } else {
    tl.to(box, CODE_BOX_IDLE_COLORS, 0)
    if (label) tl.to(label, CODE_LABEL_IDLE_COLOR, 0)
  }

  return tl
}

// Runs the glow with the scale pulse and drift only while the user has no reduced-motion preference.
const runGlow = (
  box: HTMLElement,
  label: HTMLElement | null,
  active: boolean
) => {
  const mm = gsap.matchMedia()
  mm.add('(prefers-reduced-motion: no-preference)', () => {
    buildGlowTimeline(box, label, active, true)
  })
  mm.add('(prefers-reduced-motion: reduce)', () => {
    buildGlowTimeline(box, label, active, false)
  })

  return () => mm.revert()
}

interface GateInvitationRowProps {
  invitation: InvitationOut
  busy: boolean
  onAccept: (id: string) => void
}

const GateInvitationRow = ({
  invitation,
  busy,
  onAccept,
}: GateInvitationRowProps) => {
  const { t } = useTranslation()
  const handleAccept = useCallback(
    () => onAccept(invitation.id),
    [invitation.id, onAccept]
  )

  return (
    <li className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface-raised/95 px-4 py-3">
      <div className="min-w-0">
        <p className="text-sm font-medium truncate">
          {invitation.household_name}
        </p>
        <p className="text-xs text-ink-tertiary">
          {t('invitations.from', {
            name: invitation.invited_by_nickname || invitation.invited_by_email,
          })}
        </p>
      </div>
      <Button
        size="sm"
        variant="primary"
        isDisabled={busy}
        onPress={handleAccept}
      >
        {t('common.accept')}
      </Button>
    </li>
  )
}

interface HouseholdGateProps {
  children: ReactNode
  /** Shown while the households load. */
  fallback: ReactNode
}

const HouseholdGate = ({ children, fallback }: HouseholdGateProps) => {
  const { t } = useTranslation()
  const {
    households,
    isLoadingHouseholds,
    isHouseholdsError,
    invitations,
    refetchInvitations,
    refetchHouseholds,
    retryHouseholds,
  } = useHousehold()
  const { refreshUser } = useAuth()
  const { joinByCode } = useHouseholds()
  const [busyInvitationId, setBusyInvitationId] = useState<string | null>(null)
  const [code, setCode] = useState('')
  const [joining, setJoining] = useState(false)
  const joiningRef = useRef(false)
  const [joinError, setJoinError] = useState<string | null>(null)
  const [createOpen, setCreateOpen] = useState(false)
  const isValidCode = INVITE_CODE_PATTERN.test(code.trim())
  const showValidColors = isValidCode && !joinError
  const hasInvitations = invitations.length > 0
  const codeBoxRef = useRef<HTMLFormElement>(null)
  const codeLabelRef = useRef<HTMLLabelElement>(null)
  const inviteBoxRef = useRef<HTMLDivElement>(null)
  const inviteLabelRef = useRef<HTMLParagraphElement>(null)

  useGSAP(
    () => {
      if (!codeBoxRef.current) return

      return runGlow(codeBoxRef.current, codeLabelRef.current, showValidColors)
    },
    { dependencies: [showValidColors, isLoadingHouseholds], scope: codeBoxRef }
  )

  useGSAP(
    () => {
      if (!inviteBoxRef.current) return

      return runGlow(
        inviteBoxRef.current,
        inviteLabelRef.current,
        hasInvitations
      )
    },
    { dependencies: [hasInvitations, isLoadingHouseholds], scope: inviteBoxRef }
  )

  const handleAcceptInvitation = useCallback(
    async (id: string) => {
      setBusyInvitationId(id)
      try {
        await acceptInvitation(id)
        // Accepting sets this household as active server-side — refresh the
        // cached user object too, or active_household_id stays stale.
        await refreshUser()
        refetchInvitations()
        refetchHouseholds()
        toast.success(t('invitations.joinedHousehold'), { timeout: 3000 })
      } catch (e) {
        toast.danger(errorMessage(e, t, 'invitations.acceptFailed'), {
          timeout: 3000,
        })
      } finally {
        setBusyInvitationId(null)
      }
    },
    [refetchInvitations, refetchHouseholds, refreshUser, t]
  )

  const handleJoinSubmit = useCallback(
    async (e: FormEvent) => {
      e.preventDefault()
      if (!isValidCode || joiningRef.current) return

      joiningRef.current = true
      setJoining(true)
      setJoinError(null)
      try {
        await joinByCode.mutateAsync(code.trim())
        // Same as accepting an invite — joining also sets the new household
        // active server-side, so the cached user object needs refreshing.
        await refreshUser()
        setCode('')
      } catch (err) {
        setJoinError(errorMessage(err, t, 'households.joinFailed'))
      } finally {
        joiningRef.current = false
        setJoining(false)
      }
    },
    [code, isValidCode, joinByCode, refreshUser, t]
  )

  const handleCreateOpen = useCallback(() => setCreateOpen(true), [])
  const handleCreateClose = useCallback(() => setCreateOpen(false), [])

  if (isLoadingHouseholds) return <>{fallback}</>
  if (households.length > 0) return <>{children}</>
  // A failed fetch must not look like "no household": offering create/join could duplicate one.
  if (isHouseholdsError)
    return (
      <div className="flex items-center justify-center min-h-[calc(100dvh-4rem)]">
        <HouseholdsLoadError
          className="flex-col justify-center"
          onRetry={retryHouseholds}
        />
      </div>
    )

  return (
    <div className="flex items-center justify-center px-4 py-10 min-h-[calc(100dvh-4rem)]">
      <div className="w-full max-w-sm flex flex-col gap-6 py-10">
        <div className="text-center">
          <h1 className="text-title font-semibold">
            {t('households.gateTitle')}
          </h1>
          <p className="text-sm text-ink-secondary mt-1">
            {t('households.gateSubtitle')}
          </p>
        </div>

        <form
          ref={codeBoxRef}
          onSubmit={handleJoinSubmit}
          className="flex flex-col gap-2 rounded-xl border border-line bg-surface-raised p-4"
        >
          <label
            ref={codeLabelRef}
            className="text-xs font-semibold uppercase tracking-wide text-ink-tertiary"
            htmlFor="gate-invite-code"
          >
            {t('households.haveACode')}
          </label>
          <div className="flex gap-2">
            <input
              id="gate-invite-code"
              type="text"
              autoCapitalize="characters"
              maxLength={8}
              placeholder={t('households.codePlaceholder')}
              value={code}
              onChange={(e) => {
                setCode(e.target.value)
                setJoinError(null)
              }}
              aria-invalid={joinError ? true : undefined}
              aria-describedby={
                joinError ? 'gate-invite-code-error' : undefined
              }
              className={`flex-1 px-3 py-2 text-input md:text-sm rounded-lg border border-input-border bg-surface-raised text-ink ${FIELD_FOCUS_RING} font-mono tracking-widest uppercase`}
            />
            <Button
              type="submit"
              variant="secondary"
              isDisabled={joining || !isValidCode}
            >
              {t('households.join')}
            </Button>
          </div>
          {joinError && (
            <p
              id="gate-invite-code-error"
              role="alert"
              className="text-sm text-danger"
            >
              {joinError}
            </p>
          )}
        </form>

        <div className="flex items-center gap-2 text-xs text-ink-tertiary">
          <div className="flex-1 h-px bg-line" />
          <span>{t('common.or')}</span>
          <div className="flex-1 h-px bg-line" />
        </div>

        <div
          ref={inviteBoxRef}
          className="flex flex-col gap-2 rounded-xl border border-line bg-surface-raised p-4"
        >
          <p
            ref={inviteLabelRef}
            className="text-xs font-semibold uppercase tracking-wide text-ink-tertiary"
          >
            {t('households.haveYouBeenInvited')}
          </p>
          {invitations.length > 0 ? (
            <ul className="flex flex-col gap-2">
              {invitations.map((inv) => (
                <GateInvitationRow
                  key={inv.id}
                  invitation={inv}
                  busy={busyInvitationId === inv.id}
                  onAccept={handleAcceptInvitation}
                />
              ))}
            </ul>
          ) : (
            <div className="flex items-center justify-center rounded-lg border border-dashed border-line-strong p-4">
              <p className="text-sm text-ink-tertiary">
                {t('households.noPendingInvites')}
              </p>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 text-xs text-ink-tertiary">
          <div className="flex-1 h-px bg-line" />
          <span>{t('common.or')}</span>
          <div className="flex-1 h-px bg-line" />
        </div>

        <div className="flex justify-center">
          <Button variant="primary" onPress={handleCreateOpen}>
            {t('households.createAHousehold')}
          </Button>
        </div>
      </div>

      <CreateHouseholdModal
        isOpen={createOpen}
        onClose={handleCreateClose}
        onCreated={refetchHouseholds}
      />
    </div>
  )
}

export default HouseholdGate
