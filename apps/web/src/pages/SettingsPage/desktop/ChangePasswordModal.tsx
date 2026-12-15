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
import { changePassword, requestAccountCode } from '../../../api/client'
import Modal from '../../../components/AnimatedModal'
import OtpInput from '../../../components/Auth/OtpInput'
import PasswordStrength from '../../../components/Auth/PasswordStrength'
import { useAuth } from '../../../context/AuthContext'
import { accountErrorMessage } from './accountErrors'
import ModalTextField from './ModalTextField'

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
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const busyRef = useRef(false)
  const hasPassword = user?.has_password ?? false
  const mismatch = confirm.length > 0 && confirm !== next
  const reauthReady = hasPassword
    ? current.length > 0
    : code.length === CODE_LENGTH
  const canSave =
    reauthReady && next.length >= MIN_PASSWORD_LENGTH && confirm === next

  useEffect(() => {
    if (!isOpen) return
    setCurrent('')
    setNext('')
    setConfirm('')
    setCode('')
    setCodeSent(false)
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

  const handleSendCode = useCallback(
    () =>
      run(async () => {
        await requestAccountCode('password_set')
        setCodeSent(true)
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
      if (!open) onClose()
    },
    [onClose]
  )

  const showFields = hasPassword || codeSent

  return (
    <Modal isOpen={isOpen} onOpenChange={handleOpenChange}>
      <ModalContainer size="sm" className="!rounded-xl overflow-hidden">
        <ModalDialog>
          <ModalHeader>
            {hasPassword
              ? t('settingsPage.account.changePasswordTitle')
              : t('settingsPage.account.setPasswordTitle')}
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
                <p className="text-sm text-ink-secondary">
                  {t('settingsPage.account.codeSentTo', { email: user?.email })}
                </p>
                <OtpInput
                  value={code}
                  onChange={setCode}
                  disabled={busy}
                  state={error ? 'error' : 'default'}
                />
              </>
            )}
            {hasPassword && (
              <ModalTextField
                id="change-password-current"
                type="password"
                label={t('settingsPage.account.currentPassword')}
                value={current}
                autoComplete="current-password"
                onChange={(e) => setCurrent(e.target.value)}
              />
            )}
            {showFields && (
              <>
                <div className="flex flex-col gap-2">
                  <ModalTextField
                    id="change-password-new"
                    type="password"
                    label={t('settingsPage.account.newPassword')}
                    value={next}
                    autoComplete="new-password"
                    onChange={(e) => setNext(e.target.value)}
                  />
                  <PasswordStrength password={next} />
                </div>
                <ModalTextField
                  id="change-password-confirm"
                  type="password"
                  label={t('settingsPage.account.confirmPassword')}
                  value={confirm}
                  autoComplete="new-password"
                  onChange={(e) => setConfirm(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && canSave) void handleSave()
                  }}
                />
                {mismatch && (
                  <p className="text-sm text-danger-ink" role="alert">
                    {t('settingsPage.account.passwordMismatch')}
                  </p>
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
            <Button variant="tertiary" onPress={onClose}>
              {t('common.cancel')}
            </Button>
            {showFields ? (
              <Button
                variant="primary"
                onPress={handleSave}
                isDisabled={busy || !canSave}
              >
                {t('common.save')}
              </Button>
            ) : (
              <Button
                variant="primary"
                onPress={handleSendCode}
                isDisabled={busy}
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
