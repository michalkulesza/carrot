import { useCallback, useEffect, useRef, useState } from 'react'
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
import OtpInput from '../../../components/Auth/OtpInput'
import { useAuth } from '../../../context/AuthContext'
import { accountErrorMessage } from './accountErrors'
import ModalTextField from './ModalTextField'

const CODE_LENGTH = 6
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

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
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const busyRef = useRef(false)
  const hasPassword = user?.has_password ?? false
  const email = newEmail.trim().toLowerCase()
  const canSend =
    EMAIL_PATTERN.test(email) && (!hasPassword || password.length > 0)
  const canConfirm =
    code.length === CODE_LENGTH &&
    (!needsCurrentCode || currentCode.length === CODE_LENGTH)

  useEffect(() => {
    if (!isOpen) return
    setStep('form')
    setNewEmail('')
    setPassword('')
    setCode('')
    setCurrentCode('')
    setNeedsCurrentCode(false)
    setError(null)
  }, [isOpen])

  const run = useCallback(
    async (action: () => Promise<void>) => {
      if (busyRef.current) return

      busyRef.current = true
      setBusy(true)
      setError(null)
      try {
        await action()
      } catch (e) {
        setError(accountErrorMessage(e, t))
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
    setError(null)
  }, [])

  const handleOpenChange = useCallback(
    (open: boolean) => {
      if (!open) onClose()
    },
    [onClose]
  )

  return (
    <Modal isOpen={isOpen} onOpenChange={handleOpenChange}>
      <ModalContainer size="sm" className="!rounded-xl overflow-hidden">
        <ModalDialog>
          <ModalHeader>
            {t('settingsPage.account.changeEmailTitle')}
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
                  onChange={(e) => setNewEmail(e.target.value)}
                />
                {hasPassword && (
                  <ModalTextField
                    id="change-email-password"
                    type="password"
                    label={t('settingsPage.account.currentPassword')}
                    value={password}
                    autoComplete="current-password"
                    onChange={(e) => setPassword(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && canSend) void handleSend()
                    }}
                  />
                )}
              </>
            ) : (
              <>
                <p className="text-sm text-ink-secondary">
                  {t('settingsPage.account.codeSentTo', { email })}
                </p>
                <OtpInput
                  value={code}
                  onChange={setCode}
                  onSubmit={handleConfirm}
                  disabled={busy}
                  state={error ? 'error' : 'default'}
                />
                {needsCurrentCode && (
                  <>
                    <p className="text-sm text-ink-secondary">
                      {t('settingsPage.account.codeSentToCurrent', {
                        email: user?.email,
                      })}
                    </p>
                    <OtpInput
                      value={currentCode}
                      onChange={setCurrentCode}
                      onSubmit={handleConfirm}
                      disabled={busy || code.length < CODE_LENGTH}
                      state={error ? 'error' : 'default'}
                    />
                  </>
                )}
              </>
            )}
            {error && (
              <p className="text-sm text-danger-ink" role="alert">
                {error}
              </p>
            )}
          </ModalBody>
          <ModalFooter>
            {step === 'form' ? (
              <>
                <Button variant="tertiary" onPress={onClose}>
                  {t('common.cancel')}
                </Button>
                <Button
                  variant="primary"
                  onPress={handleSend}
                  isDisabled={busy || !canSend}
                >
                  {t('settingsPage.account.sendCode')}
                </Button>
              </>
            ) : (
              <>
                <Button
                  variant="tertiary"
                  onPress={handleBack}
                  isDisabled={busy}
                >
                  {t('common.back')}
                </Button>
                <Button
                  variant="primary"
                  onPress={handleConfirm}
                  isDisabled={busy || !canConfirm}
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
