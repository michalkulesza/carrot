import { AnimatePresence } from 'framer-motion'
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type RefObject,
} from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { Plus, Settings, UserPlus } from 'react-feather'
import { useMutation } from '@tanstack/react-query'
import { toast } from '@heroui/react'
import { analytics } from '@carrot/shared/analytics'
import { useHousehold } from '../../../context/HouseholdContext'
import CreateHouseholdModal from '../../../pages/SettingsPage/CreateHouseholdModal'
import ManageHouseholdModal from '../../../pages/SettingsPage/ManageHouseholdModal'
import PopupSurface from '../../PopupSurface'
import ActionRow from './ActionRow'
import ErrorRow from './ErrorRow'
import HouseholdRow from './HouseholdRow'
import LoadingRows from './LoadingRows'
import { POPOVER_WIDTH, getMenuItems, getPopoverPosition } from './helpers'

interface HouseholdDropdownProps {
  open: boolean
  folded: boolean
  anchorRef: RefObject<HTMLButtonElement | null>
  onClose: () => void
}

const HouseholdDropdown = ({
  open,
  folded,
  anchorRef,
  onClose,
}: HouseholdDropdownProps) => {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const {
    households,
    isLoadingHouseholds,
    isHouseholdsError,
    activeHouseholdId,
    activeHousehold,
    switchHousehold,
    refetchHouseholds,
  } = useHousehold()
  const [position, setPosition] = useState({ top: 0, left: 0 })
  const [inviteOpen, setInviteOpen] = useState(false)
  const [createOpen, setCreateOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const switchingRef = useRef(false)

  const closeAndRestoreFocus = useCallback(() => {
    onClose()
    anchorRef.current?.focus()
  }, [onClose, anchorRef])

  const switchMutation = useMutation({
    mutationFn: switchHousehold,
    onSuccess: () => {
      analytics.track('household_switched', { source: 'sidebar' })
      closeAndRestoreFocus()
    },
    onError: () => {
      toast.danger(t('households.switchFailed'), { timeout: 3000 })
    },
    onSettled: () => {
      switchingRef.current = false
    },
  })
  const { mutate: switchTo } = switchMutation
  const switchingId = switchMutation.isPending
    ? (switchMutation.variables ?? null)
    : null

  const handleSelect = useCallback(
    (id: string) => {
      if (switchingRef.current) return

      if (id === activeHouseholdId) {
        closeAndRestoreFocus()

        return
      }

      switchingRef.current = true
      switchTo(id)
    },
    [activeHouseholdId, closeAndRestoreFocus, switchTo]
  )

  const handleInvite = useCallback(() => {
    onClose()
    setInviteOpen(true)
  }, [onClose])

  const handleSettings = useCallback(() => {
    onClose()
    navigate('/settings#households')
  }, [onClose, navigate])

  const handleCreate = useCallback(() => {
    onClose()
    setCreateOpen(true)
  }, [onClose])

  const handleInviteClose = useCallback(() => setInviteOpen(false), [])
  const handleCreateClose = useCallback(() => setCreateOpen(false), [])

  const handleKeyDown = useCallback(
    (e: KeyboardEvent<HTMLDivElement>) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        closeAndRestoreFocus()

        return
      }

      if (e.key === 'Tab') {
        closeAndRestoreFocus()

        return
      }

      const items = getMenuItems(menuRef.current)
      if (items.length === 0) return

      const current = items.indexOf(document.activeElement as HTMLElement)
      const lastIndex = items.length - 1
      const nextIndexByKey: Record<string, number> = {
        ArrowDown: current >= lastIndex ? 0 : current + 1,
        ArrowUp: current <= 0 ? lastIndex : current - 1,
        Home: 0,
        End: lastIndex,
      }
      const nextIndex = nextIndexByKey[e.key]
      if (nextIndex === undefined) return

      e.preventDefault()
      items[nextIndex].focus()
    },
    [closeAndRestoreFocus]
  )

  useLayoutEffect(() => {
    if (!open || !anchorRef.current) return
    setPosition(
      getPopoverPosition(anchorRef.current.getBoundingClientRect(), folded)
    )
  }, [open, folded, anchorRef])

  useEffect(() => {
    if (!open) return

    const items = getMenuItems(menuRef.current)
    const initial =
      items.find((item) => item.getAttribute('aria-checked') === 'true') ??
      items[0]
    ;(initial ?? menuRef.current)?.focus()
  }, [open, isLoadingHouseholds])

  useEffect(() => {
    if (!open) return

    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node
      if (menuRef.current?.contains(target)) return
      if (anchorRef.current?.contains(target)) return
      onClose()
    }
    document.addEventListener('pointerdown', handlePointerDown)
    window.addEventListener('resize', onClose)

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      window.removeEventListener('resize', onClose)
    }
  }, [open, onClose, anchorRef])

  const menuStyle = {
    position: 'fixed' as const,
    top: position.top,
    left: position.left,
    width: POPOVER_WIDTH,
    zIndex: 9999,
  }
  const isBlocked = switchingId !== null
  const showHouseholds = !isLoadingHouseholds && !isHouseholdsError

  return (
    <>
      {createPortal(
        <AnimatePresence>
          {open && (
            <PopupSurface
              ref={menuRef}
              role="menu"
              tabIndex={-1}
              aria-label={t('households.switchContext')}
              style={menuStyle}
              onKeyDown={handleKeyDown}
              className="rounded-[14px] border border-divider bg-surface-raised p-1.5 shadow-xl outline-none"
            >
              <div className="flex max-h-[min(50vh,320px)] flex-col overflow-y-auto">
                {isLoadingHouseholds && <LoadingRows />}
                {isHouseholdsError && !isLoadingHouseholds && (
                  <ErrorRow onRetry={refetchHouseholds} />
                )}
                {showHouseholds &&
                  households.map((household) => (
                    <HouseholdRow
                      key={household.id}
                      household={household}
                      isActive={household.id === activeHouseholdId}
                      isSwitching={household.id === switchingId}
                      isBlocked={isBlocked}
                      onSelect={handleSelect}
                    />
                  ))}
              </div>
              <div role="separator" className="my-1.5 h-px bg-divider" />
              <ActionRow
                Icon={UserPlus}
                label={t('households.invitePeople')}
                onClick={handleInvite}
              />
              <ActionRow
                Icon={Settings}
                label={t('households.householdSettings')}
                onClick={handleSettings}
              />
              <ActionRow
                Icon={Plus}
                label={t('households.createHousehold')}
                onClick={handleCreate}
              />
            </PopupSurface>
          )}
        </AnimatePresence>,
        document.body
      )}
      {activeHousehold && (
        <ManageHouseholdModal
          household={activeHousehold}
          isOpen={inviteOpen}
          onClose={handleInviteClose}
          onChanged={refetchHouseholds}
        />
      )}
      <CreateHouseholdModal
        isOpen={createOpen}
        onClose={handleCreateClose}
        onCreated={refetchHouseholds}
      />
    </>
  )
}

export default HouseholdDropdown
