import { useCallback, useMemo } from 'react'
import {
  ModalContainer,
  ModalDialog,
  ModalHeader,
  ModalBody,
} from '@heroui/react'
import { Check } from 'react-feather'
import { useTranslation } from 'react-i18next'
import { useHousehold } from '../context/HouseholdContext'
import Modal from './AnimatedModal'

interface HouseholdOption {
  id: string
  name: string
  color: string | null
}

interface HouseholdOptionRowProps {
  option: HouseholdOption
  active: boolean
  onSelect: (id: string) => void
}

const HouseholdOptionRow = ({
  option,
  active,
  onSelect,
}: HouseholdOptionRowProps) => {
  const handleClick = useCallback(() => {
    onSelect(option.id)
  }, [onSelect, option.id])

  const buttonClassName = `w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-colors ${
    active ? 'bg-control font-semibold' : 'hover:bg-surface-card'
  }`

  return (
    <li>
      <button type="button" className={buttonClassName} onClick={handleClick}>
        <span
          className="w-4 h-4 rounded-full shrink-0 border border-line"
          style={{ backgroundColor: option.color ?? 'transparent' }}
        />
        <span className="text-sm">{option.name}</span>
        {active && (
          <Check
            size={16}
            strokeWidth={2.5}
            className="ml-auto text-action-ink shrink-0"
          />
        )}
      </button>
    </li>
  )
}

interface HouseholdSwitcherProps {
  isOpen: boolean
  onClose: () => void
}

const HouseholdSwitcher = ({ isOpen, onClose }: HouseholdSwitcherProps) => {
  const { households, activeHouseholdId, switchHousehold } = useHousehold()
  const { t } = useTranslation()

  const handleSwitch = useCallback(
    async (id: string) => {
      onClose()

      if (id !== activeHouseholdId) {
        await switchHousehold(id)
      }
    },
    [onClose, activeHouseholdId, switchHousehold]
  )

  const handleOpenChange = useCallback(
    (open: boolean) => {
      if (!open) onClose()
    },
    [onClose]
  )

  const options = useMemo<HouseholdOption[]>(
    () => households.map((h) => ({ id: h.id, name: h.name, color: h.color })),
    [households]
  )

  return (
    <Modal isOpen={isOpen} onOpenChange={handleOpenChange}>
      <ModalContainer size="sm" className="!rounded-xl overflow-hidden">
        <ModalDialog>
          <ModalHeader className="pb-2">
            {t('households.switchContext')}
          </ModalHeader>
          <ModalBody className="px-2 pb-4">
            <ul className="flex flex-col gap-1">
              {options.map((opt) => (
                <HouseholdOptionRow
                  key={opt.id}
                  option={opt}
                  active={opt.id === activeHouseholdId}
                  onSelect={handleSwitch}
                />
              ))}
            </ul>
          </ModalBody>
        </ModalDialog>
      </ModalContainer>
    </Modal>
  )
}

export default HouseholdSwitcher
