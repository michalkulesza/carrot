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
import { confirmEmailChange, requestEmailChange } from '../../../api/client'
import Modal from '../../../components/AnimatedModal'
import ModalTitle from '../../../components/ModalTitle'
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

const CODE_LENGTH = 6
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const FORM_FIELDS: AccountErrorField[] = ['email', 'currentPassword']
const CODE_FIELDS: AccountErrorField[] = ['code']

type Step = 'form' | 'code'

interface ChangeEmailModalProps {
  isOpen: boolean
  onClose: () => void
}

const ChangeEmailModal = ({ isOpen, onClose }: ChangeEmailModalProps) => {
  const { t } = useTranslation()
  const { user, refreshUser } = useAuth()
  const [step, setStep] = useState<Step>('form')
  const [newEmail, setNewEmail] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [currentCode, setCurrentCode] = useState('')
  const [needsCurrentCode, setNeedsCurrentCode] = useState(false)
  const [codeSentAt, setCodeSentAt] = useState(0)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<AccountFailure | null>(null)
  const busyRef = useRef(false)
  const hasPassword = user?.has_password ?? false
  const email = newEmail.trim().toLowerCase()
  const canSend =
    EMAIL_PATTERN.test(email) && (!hasPassword || password.length > 0)
  const canConfirm =
    code.length === CODE_LENGTH &&
    (!needsCurrentCode || currentCode.length === CODE_LENGTH)

  const [wasOpen, setWasOpen] = useState(isOpen)
  if (wasOpen !== isOpen) {
    setWasOpen(isOpen)
    if (isOpen) {
      setStep('form')
      setNewEmail('')
      setPassword('')
      setCode('')
      setCurrentCode('')
      setNeedsCurrentCode(false)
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

  const handleSend = useCallback(
    () =>
      run(async () => {
        const result = await requestEmailChange(
          email,
          hasPassword ? password : undefined
        )
        setNeedsCurrentCode(result.requiresCurrentEmailCode)
        setCode('')
        setCurrentCode('')
        setStep('code')
        setCodeSentAt(Date.now())
      }),
    [run, email, hasPassword, password]
  )

  const handleConfirm = useCallback(
    () =>
      run(async () => {
        await confirmEmailChange(
          email,
          code,
          needsCurrentCode ? currentCode : undefined
        )
        await refreshUser()
        toast.success(t('settingsPage.account.emailChanged'), { timeout: 3000 })
        onClose()
      }),
    [run, email, code, currentCode, needsCurrentCode, refreshUser, onClose, t]
  )

  const handleBack = useCallback(() => {
    setStep('form')
    setFailure(null)
  }, [])

  const generalError = generalErrorFor(
    failure,
    step === 'form' ? FORM_FIELDS : CODE_FIELDS
  )
  const codeError = fieldErrorFor(failure, 'code')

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
              {t('settingsPage.account.changeEmailTitle')}
            </ModalTitle>
          </ModalHeader>
          <ModalBody className="flex flex-col gap-4">
            {step === 'form' ? (
              <>
                <p className="text-sm text-ink-secondary">
                  {t('settingsPage.account.changeEmailIntro', {
                    email: user?.email,
                  })}
                </p>
                <ModalTextField
                  id="change-email-new"
                  type="email"
                  label={t('settingsPage.account.newEmail')}
                  value={newEmail}
                  autoComplete="email"
                  autoFocus
                  error={fieldErrorFor(failure, 'email')}
                  onChange={(e) => setNewEmail(e.target.value)}
                />
                {hasPassword && (
                  <ModalPasswordField
                    id="change-email-password"
                    label={t('settingsPage.account.currentPassword')}
                    value={password}
                    autoComplete="current-password"
                    error={fieldErrorFor(failure, 'currentPassword')}
                    onChange={(e) => setPassword(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && canSend) void handleSend()
                    }}
                  />
                )}
              </>
            ) : (
              <>
                <p
                  id="change-email-code-help"
                  className="text-sm text-ink-secondary"
                >
                  {t('settingsPage.account.codeSentTo', { email })}
                </p>
                <OtpInput
                  value={code}
                  onChange={setCode}
                  onSubmit={handleConfirm}
                  disabled={busy}
                  label={t('a11y.account.codeNewEmail')}
                  describedBy="change-email-code-help"
                  error={codeError}
                />
                <ResendCodeButton
                  sentAt={codeSentAt}
                  busy={busy}
                  onResend={handleSend}
                />
                {needsCurrentCode && (
                  <>
                    <p
                      id="change-email-current-code-help"
                      className="text-sm text-ink-secondary"
                    >
                      {t('settingsPage.account.codeSentToCurrent', {
                        email: user?.email,
                      })}
                    </p>
                    <OtpInput
                      value={currentCode}
                      onChange={setCurrentCode}
                      onSubmit={handleConfirm}
                      disabled={busy || code.length < CODE_LENGTH}
                      label={t('a11y.account.codeCurrentEmail')}
                      describedBy="change-email-current-code-help"
                      state={codeError ? 'error' : 'default'}
                    />
                  </>
                )}
              </>
            )}
            {generalError && (
              <p className="text-sm text-danger-ink" role="alert">
                {generalError}
              </p>
            )}
          </ModalBody>
          <ModalFooter>
            {step === 'form' ? (
              <>
                <Button variant="tertiary" onPress={onClose} isDisabled={busy}>
                  {t('common.cancel')}
                </Button>
                <Button
                  variant="primary"
                  onPress={handleSend}
                  isPending={busy}
                  isDisabled={!canSend}
                >
                  {t('settingsPage.account.sendCode')}
                </Button>
              </>
            ) : (
              <>
                <Button
                  variant="tertiary"
                  onPress={handleBack}
                  isPending={busy}
                >
                  {t('common.back')}
                </Button>
                <Button
                  variant="primary"
                  onPress={handleConfirm}
                  isPending={busy}
                  isDisabled={!canConfirm}
                >
                  {t('settingsPage.account.confirmChange')}
                </Button>
              </>
            )}
          </ModalFooter>
        </ModalDialog>
      </ModalContainer>
    </Modal>
  )
}

export default ChangeEmailModal
