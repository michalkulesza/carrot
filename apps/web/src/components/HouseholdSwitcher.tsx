import { useCallback, useMemo } from 'react'
import {
  ModalContainer,
  ModalDialog,
  ModalHeader,
  ModalBody,
} from '@heroui/react'
import { Check } from 'react-feather'
import { useTranslation } from 'react-i18next'
import { useHousehold } from '../context/useHousehold'
import Modal from './AnimatedModal'
import HouseholdsLoadError from './HouseholdsLoadError'
import Skeleton from './Skeleton'
import SkeletonRegion from './Skeleton/SkeletonRegion'
import SkeletonText from './Skeleton/SkeletonText'
import ModalTitle from './ModalTitle'
import { FOCUS_RING } from '../utils/focusRing'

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

  const buttonClassName = `w-full flex cursor-pointer items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-colors motion-reduce:transition-none ${FOCUS_RING} ${
    active ? 'bg-control font-semibold' : 'hover:bg-surface-card'
  }`

  return (
    <li>
      <button
        type="button"
        className={buttonClassName}
        aria-current={active ? 'true' : undefined}
        onClick={handleClick}
      >
        <span
          aria-hidden="true"
          className="w-4 h-4 rounded-full shrink-0 border border-line"
          style={{ backgroundColor: option.color ?? 'transparent' }}
        />
        <span className="text-sm">{option.name}</span>
        {active && (
          <Check
            aria-hidden="true"
            size={16}
            strokeWidth={2.5}
            className="ml-auto text-action-ink shrink-0"
          />
        )}
      </button>
    </li>
  )
}

const SKELETON_ROWS = [0, 1]

/** Same padding and text size as HouseholdOptionRow, so the list keeps its height. */
const HouseholdOptionRowSkeleton = () => (
  <span className="flex w-full items-center gap-3 px-3 py-2.5">
    <Skeleton className="h-4 w-4 shrink-0 rounded-full" />
    <SkeletonText className="text-sm" width="w-32" />
  </span>
)

interface HouseholdSwitcherProps {
  isOpen: boolean
  onClose: () => void
}

const HouseholdSwitcher = ({ isOpen, onClose }: HouseholdSwitcherProps) => {
  const {
    households,
    isLoadingHouseholds,
    isHouseholdsError,
    retryHouseholds,
    activeHouseholdId,
    switchHousehold,
  } = useHousehold()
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
            <ModalTitle>{t('households.switchContext')}</ModalTitle>
          </ModalHeader>
          <ModalBody className="px-2 pb-4">
            {isLoadingHouseholds ? (
              <SkeletonRegion className="flex flex-col gap-1">
                {SKELETON_ROWS.map((row) => (
                  <HouseholdOptionRowSkeleton key={row} />
                ))}
              </SkeletonRegion>
            ) : isHouseholdsError ? (
              <HouseholdsLoadError className="px-3" onRetry={retryHouseholds} />
            ) : (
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
            )}
          </ModalBody>
        </ModalDialog>
      </ModalContainer>
    </Modal>
  )
}

export default HouseholdSwitcher
