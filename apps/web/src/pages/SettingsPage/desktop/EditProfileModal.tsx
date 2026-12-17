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
import { updateNickname } from '../../../api/client'
import Modal from '../../../components/AnimatedModal'
import ModalTitle from '../../../components/ModalTitle'
import { useAuth } from '../../../context/useAuth'
import { accountErrorMessage } from './accountErrors'
import ModalTextField from './ModalTextField'

const MAX_NICKNAME_LENGTH = 50

interface EditProfileModalProps {
  isOpen: boolean
  onClose: () => void
}

const EditProfileModal = ({ isOpen, onClose }: EditProfileModalProps) => {
  const { t } = useTranslation()
  const { user, refreshUser } = useAuth()
  const [nickname, setNickname] = useState(user?.nickname ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const busyRef = useRef(false)
  const savedNickname = user?.nickname ?? ''
  const trimmed = nickname.trim()
  const unchanged = trimmed === savedNickname

  const seedKey = JSON.stringify([isOpen, savedNickname])
  const [prevSeedKey, setPrevSeedKey] = useState(seedKey)
  if (seedKey !== prevSeedKey) {
    setPrevSeedKey(seedKey)
    if (isOpen) {
      setNickname(savedNickname)
      setError(null)
    }
  }

  const handleSave = useCallback(async () => {
    if (busyRef.current || unchanged) return

    busyRef.current = true
    setBusy(true)
    setError(null)
    try {
      await updateNickname(trimmed)
      await refreshUser()
      toast.success(t('settings.saved'), { timeout: 2000 })
      onClose()
    } catch (e) {
      setError(accountErrorMessage(e, t))
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }, [trimmed, unchanged, refreshUser, onClose, t])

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
            <ModalTitle>{t('settingsPage.editProfile')}</ModalTitle>
          </ModalHeader>
          <ModalBody className="flex flex-col gap-3">
            <ModalTextField
              id="profile-nickname"
              label={t('auth.nickname')}
              hint={t('auth.nicknameHint')}
              error={error}
              value={nickname}
              maxLength={MAX_NICKNAME_LENGTH}
              autoComplete="nickname"
              onChange={(e) => setNickname(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleSave()
              }}
            />
          </ModalBody>
          <ModalFooter>
            <Button variant="tertiary" onPress={onClose}>
              {t('common.cancel')}
            </Button>
            <Button
              variant="primary"
              onPress={handleSave}
              isPending={busy}
              isDisabled={unchanged}
            >
              {t('common.save')}
            </Button>
          </ModalFooter>
        </ModalDialog>
      </ModalContainer>
    </Modal>
  )
}

export default EditProfileModal
