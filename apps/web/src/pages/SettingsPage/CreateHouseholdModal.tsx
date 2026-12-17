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
import { createHousehold } from '../../api/client'
import { useAuth } from '../../context/useAuth'
import Modal from '../../components/AnimatedModal'
import ModalTitle from '../../components/ModalTitle'
import ColorSwatchPicker from './ColorSwatchPicker'
import ModalTextField from './desktop/ModalTextField'
import { PRESET_COLORS } from './helpers'

// PRESET_COLORS is a non-empty constant list.
const DEFAULT_COLOR: string = PRESET_COLORS[0]!

const MIN_NAME_LENGTH = 3

interface CreateHouseholdModalProps {
  isOpen: boolean
  onClose: () => void
  onCreated: () => void
}

const CreateHouseholdModal = ({
  isOpen,
  onClose,
  onCreated,
}: CreateHouseholdModalProps) => {
  const { t } = useTranslation()
  const { refreshUser } = useAuth()
  const [name, setName] = useState('')
  const [color, setColor] = useState(DEFAULT_COLOR)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const busyRef = useRef(false)
  const isNameValid = name.trim().length >= MIN_NAME_LENGTH

  const handleCreate = useCallback(async () => {
    if (!isNameValid || busyRef.current) return

    busyRef.current = true
    setBusy(true)
    setError(null)
    try {
      await createHousehold(name.trim(), color)
      // The new household is set server-side as the user's active household —
      // refresh the cached user object too, or the sidebar keeps showing the
      // stale (pre-creation) active_household_id and renders no household name.
      await refreshUser()
      toast.success(t('settings.householdCreated'), { timeout: 3000 })
      setName('')
      setColor(DEFAULT_COLOR)
      onCreated()
      onClose()
    } catch (e) {
      setError(
        e instanceof Error ? e.message : t('settings.createHouseholdFailed')
      )
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }, [name, color, isNameValid, onCreated, onClose, refreshUser, t])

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
            <ModalTitle>{t('settings.newHouseholdTitle')}</ModalTitle>
          </ModalHeader>
          <ModalBody className="flex flex-col gap-4">
            <ModalTextField
              id="household-name"
              type="text"
              label={t('settings.householdNameOptional')}
              hint={t('a11y.account.householdNameMin', {
                min: MIN_NAME_LENGTH,
              })}
              placeholder={t('settings.householdNamePlaceholder')}
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleCreate()
              }}
            />
            <div className="flex flex-col gap-2">
              <h3 className="text-sm font-medium">
                {t('settings.colorLabel')}
              </h3>
              <ColorSwatchPicker
                value={color}
                onChange={setColor}
                ariaLabel={t('settings.colorLabel')}
              />
            </div>
            {error && (
              <p role="alert" className="text-sm text-danger-ink">
                {error}
              </p>
            )}
          </ModalBody>
          <ModalFooter>
            <Button variant="tertiary" onPress={onClose}>
              {t('common.cancel')}
            </Button>
            <Button
              variant="primary"
              onPress={handleCreate}
              isPending={busy}
              isDisabled={!isNameValid}
            >
              {t('common.create')}
            </Button>
          </ModalFooter>
        </ModalDialog>
      </ModalContainer>
    </Modal>
  )
}

export default CreateHouseholdModal
