import { useCallback, useMemo, useRef, useState, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { useMutation } from '@tanstack/react-query'
import type { TFunction } from 'i18next'
import { toast } from '@heroui/react'
import { analytics } from '@carrot/shared/analytics'
import type { HouseholdOut } from '@carrot/shared/types'
import { useHousehold } from '../../../context/useHousehold'
import CreateHouseholdModal from '../../../pages/SettingsPage/CreateHouseholdModal'
import ManageHouseholdModal from '../../../pages/SettingsPage/ManageHouseholdModal'
import Avatar from '../../Avatar'
import ContextMenu from '../../ContextMenu'
import type { ContextMenuEntry } from '../../ContextMenu/types'
import {
  ALERT_ICON_PATH,
  CREATE_ICON_PATH,
  INVITE_ICON_PATH,
  SETTINGS_ICON_PATH,
} from '../Icons'
import { useMenuAnchor } from '../../ContextMenu/useMenuAnchor'

interface HouseholdDropdownProps {
  open: boolean
  folded: boolean
  anchorRef: RefObject<HTMLButtonElement | null>
  onClose: () => void
}

const MENU_WIDTH = 300

const getHouseholdMeta = (
  { member_count, recipe_count }: HouseholdOut,
  t: TFunction
) => {
  const recipes = t('households.recipeCount', { count: recipe_count })
  if (member_count <= 1) return t('households.justYou', { recipes })

  const members = t('households.memberCount', { count: member_count })

  return t('households.membersAndRecipes', { members, recipes })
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
    retryHouseholds,
  } = useHousehold()
  const measured = useMenuAnchor(open, folded, anchorRef)
  const [inviteOpen, setInviteOpen] = useState(false)
  const [createOpen, setCreateOpen] = useState(false)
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

  const handleInvite = useCallback(() => setInviteOpen(true), [])
  const handleSettings = useCallback(
    () => navigate('/settings#households'),
    [navigate]
  )
  const handleCreate = useCallback(() => setCreateOpen(true), [])
  const handleInviteClose = useCallback(() => setInviteOpen(false), [])
  const handleCreateClose = useCallback(() => setCreateOpen(false), [])

  const items = useMemo<ContextMenuEntry[]>(() => {
    const isBlocked = switchingId !== null
    const householdRows: ContextMenuEntry[] = isLoadingHouseholds
      ? [
          {
            id: 'loading',
            label: t('common.loading'),
            inert: true,
            loading: true,
          },
        ]
      : isHouseholdsError
        ? [
            {
              id: 'error',
              label: t('households.loadFailed'),
              iconPath: ALERT_ICON_PATH,
              destructive: true,
              inert: true,
            },
            {
              id: 'retry',
              label: t('common.tryAgain'),
              keepOpen: true,
              onSelect: retryHouseholds,
            },
          ]
        : households.map((household) => ({
            id: household.id,
            label: household.name,
            subtitle: getHouseholdMeta(household, t),
            icon: (
              <Avatar
                name={household.name}
                color={household.color}
                size="md"
                shape="square"
                decorative
              />
            ),
            checked: household.id === activeHouseholdId,
            loading: household.id === switchingId,
            disabled: isBlocked && household.id !== switchingId,
            // Stays open while switching; closes itself once the switch succeeds.
            keepOpen: household.id !== activeHouseholdId,
            onSelect: () => handleSelect(household.id),
          }))

    return [
      { id: 'title', sectionTitle: t('households.title') },
      ...householdRows,
      { id: 'separator-actions', separator: true },
      {
        id: 'invite',
        label: t('households.invitePeople'),
        iconPath: INVITE_ICON_PATH,
        onSelect: handleInvite,
      },
      {
        id: 'settings',
        label: t('households.householdSettings'),
        iconPath: SETTINGS_ICON_PATH,
        onSelect: handleSettings,
      },
      {
        id: 'create',
        label: t('households.createHousehold'),
        iconPath: CREATE_ICON_PATH,
        onSelect: handleCreate,
      },
    ]
  }, [
    t,
    households,
    isLoadingHouseholds,
    isHouseholdsError,
    activeHouseholdId,
    switchingId,
    retryHouseholds,
    handleSelect,
    handleInvite,
    handleSettings,
    handleCreate,
  ])

  return (
    <>
      {measured && (
        <ContextMenu
          items={items}
          anchor={measured.anchor}
          ariaLabel={t('households.switchContext')}
          width={MENU_WIDTH}
          placement={folded ? 'right-start' : 'below-start'}
          returnFocusTo={measured.trigger}
          onClose={onClose}
        />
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
