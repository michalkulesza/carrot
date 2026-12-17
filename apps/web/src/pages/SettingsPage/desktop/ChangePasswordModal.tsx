import { useCallback, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Button,
  ModalBody,
  ModalContainer,
  ModalDialog,
  ModalFooter,
  ModalHeader,
  toast,
} from '@heroui/react'
import { changePassword, requestAccountCode } from '../../../api/client'
import Modal from '../../../components/AnimatedModal'
import ModalTitle from '../../../components/ModalTitle'
import OtpInput from '../../../components/Auth/OtpInput'
import PasswordStrength from '../../../components/Auth/PasswordStrength'
import { useAuth } from '../../../context/useAuth'
import {
  accountFailure,
  fieldErrorFor,
  generalErrorFor,
  type AccountErrorField,
  type AccountFailure,
} from './accountErrors'
import ModalPasswordField from './ModalPasswordField'
import ResendCodeButton from './ResendCodeButton'

const CODE_LENGTH = 6
const MIN_PASSWORD_LENGTH = 8

interface ChangePasswordModalProps {
  isOpen: boolean
  onClose: () => void
}

const ChangePasswordModal = ({ isOpen, onClose }: ChangePasswordModalProps) => {
  const { t } = useTranslation()
  const { user, refreshUser } = useAuth()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [code, setCode] = useState('')
  const [codeSent, setCodeSent] = useState(false)
  const [codeSentAt, setCodeSentAt] = useState(0)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<AccountFailure | null>(null)
  const busyRef = useRef(false)
  const hasPassword = user?.has_password ?? false
  const mismatch = confirm.length > 0 && confirm !== next
  const reauthReady = hasPassword
    ? current.length > 0
    : code.length === CODE_LENGTH
  const canSave =
    reauthReady && next.length >= MIN_PASSWORD_LENGTH && confirm === next

  const [wasOpen, setWasOpen] = useState(isOpen)
  if (wasOpen !== isOpen) {
    setWasOpen(isOpen)
    if (isOpen) {
      setCurrent('')
      setNext('')
      setConfirm('')
      setCode('')
      setCodeSent(false)
      setCodeSentAt(0)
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
      } finally {
        busyRef.current = false
        setBusy(false)
      }
    },
    [t]
  )

  const handleSendCode = useCallback(
    () =>
      run(async () => {
        await requestAccountCode('password_set')
        setCodeSent(true)
        setCodeSentAt(Date.now())
      }),
    [run]
  )

  const handleSave = useCallback(
    () =>
      run(async () => {
        await changePassword(
          next,
          hasPassword ? { currentPassword: current } : { code }
        )
        await refreshUser()
        toast.success(t('settingsPage.account.passwordChanged'), {
          timeout: 3000,
        })
        onClose()
      }),
    [run, next, hasPassword, current, code, refreshUser, onClose, t]
  )

  const handleOpenChange = useCallback(
    (open: boolean) => {
      if (!open && !busyRef.current) onClose()
    },
    [onClose]
  )

  const showFields = hasPassword || codeSent
  const visibleFields: AccountErrorField[] = []
  if (hasPassword) visibleFields.push('currentPassword')
  else if (codeSent) visibleFields.push('code')
  if (showFields) visibleFields.push('newPassword')
  const generalError = generalErrorFor(failure, visibleFields)

  return (
    <Modal isOpen={isOpen} onOpenChange={handleOpenChange}>
      <ModalContainer size="sm" className="!rounded-xl overflow-hidden">
        <ModalDialog>
          <ModalHeader>
            <ModalTitle>
              {hasPassword
                ? t('settingsPage.account.changePasswordTitle')
                : t('settingsPage.account.setPasswordTitle')}
            </ModalTitle>
          </ModalHeader>
          <ModalBody className="flex flex-col gap-4">
            {!hasPassword && !codeSent && (
              <p className="text-sm text-ink-secondary">
                {t('settingsPage.account.setPasswordIntro', {
                  email: user?.email,
                })}
              </p>
            )}
            {!hasPassword && codeSent && (
              <>
                <p
                  id="change-password-code-help"
                  className="text-sm text-ink-secondary"
                >
                  {t('settingsPage.account.codeSentTo', { email: user?.email })}
                </p>
                <OtpInput
                  value={code}
                  onChange={setCode}
                  disabled={busy}
                  describedBy="change-password-code-help"
                  error={fieldErrorFor(failure, 'code')}
                />
                <ResendCodeButton
                  sentAt={codeSentAt}
                  busy={busy}
                  onResend={handleSendCode}
                />
              </>
            )}
            {hasPassword && (
              <ModalPasswordField
                id="change-password-current"
                label={t('settingsPage.account.currentPassword')}
                value={current}
                autoComplete="current-password"
                autoFocus
                error={fieldErrorFor(failure, 'currentPassword')}
                onChange={(e) => setCurrent(e.target.value)}
              />
            )}
            {showFields && (
              <>
                <div className="flex flex-col gap-2">
                  <ModalPasswordField
                    id="change-password-new"
                    label={t('settingsPage.account.newPassword')}
                    value={next}
                    autoComplete="new-password"
                    error={fieldErrorFor(failure, 'newPassword')}
                    onChange={(e) => setNext(e.target.value)}
                  />
                  <PasswordStrength password={next} />
                </div>
                <ModalPasswordField
                  id="change-password-confirm"
                  label={t('settingsPage.account.confirmPassword')}
                  value={confirm}
                  autoComplete="new-password"
                  error={
                    mismatch ? t('settingsPage.account.passwordMismatch') : null
                  }
                  onChange={(e) => setConfirm(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && canSave) void handleSave()
                  }}
                />
              </>
            )}
            {generalError && (
              <p className="text-sm text-danger-ink" role="alert">
                {generalError}
              </p>
            )}
          </ModalBody>
          <ModalFooter>
            <Button variant="tertiary" onPress={onClose} isDisabled={busy}>
              {t('common.cancel')}
            </Button>
            {showFields ? (
              <Button
                variant="primary"
                onPress={handleSave}
                isPending={busy}
                isDisabled={!canSave}
              >
                {t('common.save')}
              </Button>
            ) : (
              <Button
                variant="primary"
                onPress={handleSendCode}
                isPending={busy}
              >
                {t('settingsPage.account.sendCode')}
              </Button>
            )}
          </ModalFooter>
        </ModalDialog>
      </ModalContainer>
    </Modal>
  )
}

export default ChangePasswordModal
