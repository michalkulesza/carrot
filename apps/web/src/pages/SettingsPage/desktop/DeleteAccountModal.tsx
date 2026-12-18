import { useCallback, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import {
  Button,
  ModalBody,
  ModalContainer,
  ModalDialog,
  ModalFooter,
  ModalHeader,
} from '@heroui/react'
import { deleteAccount, requestAccountCode } from '../../../api/client'
import Modal from '../../../components/AnimatedModal'
import ModalTitle from '../../../components/ModalTitle'
import SkeletonRegion from '../../../components/Skeleton/SkeletonRegion'
import SkeletonText from '../../../components/Skeleton/SkeletonText'
import OtpInput from '../../../components/Auth/OtpInput'
import { useAuth } from '../../../context/useAuth'
import {
  accountFailure,
  fieldErrorFor,
  generalErrorFor,
  type AccountErrorField,
  type AccountFailure,
} from './accountErrors'
import ModalPasswordField from './ModalPasswordField'
import ModalTextField from './ModalTextField'
import ResendCodeButton from './ResendCodeButton'
import { useDeletionImpact } from './useDeletionImpact'

const CODE_LENGTH = 6

interface DeleteAccountModalProps {
  isOpen: boolean
  onClose: () => void
}

interface HouseholdNamesProps {
  label: string
  names: string[]
}

const HouseholdNames = ({ label, names }: HouseholdNamesProps) =>
  names.length > 0 ? (
    <p className="text-sm text-ink-secondary">
      <span className="font-semibold text-ink">{label}</span> {names.join(', ')}
    </p>
  ) : null

const DeleteAccountModal = ({ isOpen, onClose }: DeleteAccountModalProps) => {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { user, logout, endLocalSession } = useAuth()
  const impact = useDeletionImpact()
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [codeSent, setCodeSent] = useState(false)
  const [typedEmail, setTypedEmail] = useState('')
  const [codeSentAt, setCodeSentAt] = useState(0)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<AccountFailure | null>(null)
  const busyRef = useRef(false)
  const hasPassword = user?.has_password ?? false
  const emailMatches =
    typedEmail.trim().toLowerCase() === (user?.email ?? '').toLowerCase()
  const reauthReady = hasPassword
    ? password.length > 0
    : code.length === CODE_LENGTH
  const canDelete = emailMatches && reauthReady
  const visibleFields: AccountErrorField[] = hasPassword
    ? ['currentPassword']
    : codeSent
      ? ['code']
      : []
  const generalError = generalErrorFor(failure, visibleFields)

  const [prevOpen, setPrevOpen] = useState(isOpen)
  if (isOpen !== prevOpen) {
    setPrevOpen(isOpen)
    if (isOpen) {
      setPassword('')
      setCode('')
      setCodeSent(false)
      setCodeSentAt(0)
      setTypedEmail('')
      setFailure(null)
    }
  }

  const run = useCallback(
    async (action: () => Promise<void>) => {
      if (busyRef.current) return

      busyRef.current = true
      setBusy(true)
      setFailure(null)
      try {
        await action()
      } catch (e) {
        setFailure(accountFailure(e, t))
        busyRef.current = false
        setBusy(false)
      }
    },
    [t]
  )

  const handleSendCode = useCallback(
    () =>
      run(async () => {
        await requestAccountCode('account_delete')
        setCodeSent(true)
        setCodeSentAt(Date.now())
        busyRef.current = false
        setBusy(false)
      }),
    [run]
  )

  const handleDelete = useCallback(
    () =>
      run(async () => {
        await deleteAccount(
          hasPassword ? { currentPassword: password } : { code }
        )
        // The session is gone with the account; always drop local state and leave, even if
        // the server logout call fails. The busy guard stays on while we navigate.
        try {
          await logout()
        } catch {
          // Account is already deleted; the server session is moot.
        } finally {
          endLocalSession()
          navigate('/', { replace: true })
        }
      }),
    [run, hasPassword, password, code, logout, endLocalSession, navigate]
  )

  const handleOpenChange = useCallback(
    (open: boolean) => {
      if (!open && !busyRef.current) onClose()
    },
    [onClose]
  )

  return (
    <Modal isOpen={isOpen} onOpenChange={handleOpenChange}>
      <ModalContainer size="sm" className="!rounded-xl overflow-hidden">
        <ModalDialog>
          <ModalHeader>
            <ModalTitle>
              {t('settingsPage.account.deleteAccountTitle')}
            </ModalTitle>
          </ModalHeader>
          <ModalBody className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <p className="text-sm text-ink-secondary">
                {t('settingsPage.account.deleteAccountBody')}
              </p>
              {impact.isLoading && (
                <SkeletonRegion>
                  <SkeletonText className="text-sm" width="w-2/3" />
                </SkeletonRegion>
              )}
              <HouseholdNames
                label={t('settingsPage.account.deleteHouseholdsDeleted')}
                names={impact.deleted.map((household) => household.name)}
              />
              <HouseholdNames
                label={t('settingsPage.account.deleteHouseholdsHandedOver')}
                names={impact.handedOver.map((household) => household.name)}
              />
            </div>

            {hasPassword ? (
              <ModalPasswordField
                id="delete-account-password"
                label={t('settingsPage.account.currentPassword')}
                value={password}
                autoComplete="current-password"
                error={fieldErrorFor(failure, 'currentPassword')}
                onChange={(e) => setPassword(e.target.value)}
              />
            ) : codeSent ? (
              <div className="flex flex-col gap-2">
                <p
                  id="delete-account-code-help"
                  className="text-sm text-ink-secondary"
                >
                  {t('settingsPage.account.codeSentTo', { email: user?.email })}
                </p>
                <OtpInput
                  value={code}
                  onChange={setCode}
                  disabled={busy}
                  describedBy="delete-account-code-help"
                  error={fieldErrorFor(failure, 'code')}
                />
                <ResendCodeButton
                  sentAt={codeSentAt}
                  busy={busy}
                  onResend={handleSendCode}
                />
              </div>
            ) : (
              <Button
                variant="secondary"
                onPress={handleSendCode}
                isPending={busy}
              >
                {t('settingsPage.account.emailMeCode')}
              </Button>
            )}

            <ModalTextField
              id="delete-account-email"
              type="email"
              label={t('settingsPage.account.deleteTypeEmail', {
                email: user?.email,
              })}
              value={typedEmail}
              autoComplete="off"
              onChange={(e) => setTypedEmail(e.target.value)}
            />
            {generalError && (
              <p className="text-sm text-danger-ink" role="alert">
                {generalError}
              </p>
            )}
          </ModalBody>
          <ModalFooter>
            <Button variant="tertiary" onPress={onClose} isPending={busy}>
              {t('common.cancel')}
            </Button>
            <Button
              variant="danger"
              onPress={handleDelete}
              isPending={busy}
              isDisabled={!canDelete}
            >
              {t('settingsPage.account.deleteAccountConfirm')}
            </Button>
          </ModalFooter>
        </ModalDialog>
      </ModalContainer>
    </Modal>
  )
}

export default DeleteAccountModal
