import { errorMessage } from '@carrot/shared/api/errorMessage'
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
import { useHouseholds } from '@carrot/shared/hooks/useHouseholds'
import Modal from '../../../components/AnimatedModal'
import ModalTitle from '../../../components/ModalTitle'
import { useAuth } from '../../../context/useAuth'
import ModalTextField from './ModalTextField'

const INVITE_CODE_PATTERN = /^[A-Z0-9]{8}$/i

interface JoinHouseholdModalProps {
  isOpen: boolean
  onClose: () => void
}

const JoinHouseholdModal = ({ isOpen, onClose }: JoinHouseholdModalProps) => {
  const { t } = useTranslation()
  const { refreshUser } = useAuth()
  const { joinByCode } = useHouseholds()
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const busyRef = useRef(false)
  const isValid = INVITE_CODE_PATTERN.test(code.trim())

  const [prevOpen, setPrevOpen] = useState(isOpen)
  if (isOpen !== prevOpen) {
    setPrevOpen(isOpen)
    if (isOpen) {
      setCode('')
      setError(null)
    }
  }

  const handleJoin = useCallback(async () => {
    if (!isValid || busyRef.current) return

    busyRef.current = true
    setBusy(true)
    setError(null)
    try {
      await joinByCode.mutateAsync(code.trim())
      // Joining sets the new household active server-side.
      await refreshUser()
      toast.success(t('invitations.joinedHousehold'), { timeout: 3000 })
      onClose()
    } catch (e) {
      setError(errorMessage(e, t, 'households.joinFailed'))
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }, [isValid, code, joinByCode, refreshUser, onClose, t])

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
            <ModalTitle>{t('settings.joinWithCode')}</ModalTitle>
          </ModalHeader>
          <ModalBody className="flex flex-col gap-3">
            <ModalTextField
              id="join-household-code"
              label={t('households.haveACode')}
              placeholder={t('households.codePlaceholder')}
              error={error}
              value={code}
              autoCapitalize="characters"
              autoComplete="off"
              maxLength={8}
              className="font-mono uppercase tracking-widest"
              onChange={(e) => setCode(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleJoin()
              }}
            />
          </ModalBody>
          <ModalFooter>
            <Button variant="tertiary" onPress={onClose}>
              {t('common.cancel')}
            </Button>
            <Button
              variant="primary"
              onPress={handleJoin}
              isPending={busy}
              isDisabled={!isValid}
            >
              {t('households.join')}
            </Button>
          </ModalFooter>
        </ModalDialog>
      </ModalContainer>
    </Modal>
  )
}

export default JoinHouseholdModal
