import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import type { HouseholdOut } from '@carrot/shared/types'
import { getInitials } from '@carrot/shared/utils/initials'
import type { ContextMenuEntry } from '../../../components/ContextMenu/types'
import { getHouseholdSubline } from './householdMeta'
import { ICON_LOGOUT } from './icons'
import MoreMenuButton from '../../../components/ContextMenu/MoreMenuButton'
import RowButton from './RowButton'
import SettingsRow from './SettingsRow'

interface HouseholdRowProps {
  household: HouseholdOut
  isCurrent: boolean
  switching: boolean
  onSwitch: (household: HouseholdOut) => void
  onLeave: (household: HouseholdOut) => void
}

const HouseholdRow = ({
  household,
  isCurrent,
  switching,
  onSwitch,
  onLeave,
}: HouseholdRowProps) => {
  const { t } = useTranslation()
  const navigate = useNavigate()

  const menuItems = useMemo<ContextMenuEntry[]>(
    () => [
      {
        id: 'leave',
        label: t('settingsPage.household.leaveMenu'),
        iconPath: ICON_LOGOUT,
        destructive: true,
        onSelect: () => onLeave(household),
      },
    ],
    [t, household, onLeave]
  )

  return (
    <SettingsRow
      tile={getInitials(household.name)}
      tileColor={household.color}
      title={household.name}
      sub={getHouseholdSubline(household, isCurrent, t)}
      trailing={
        isCurrent ? (
          <>
            <RowButton
              onClick={() => navigate(`/settings/household/${household.id}`)}
              ariaLabel={`${t('settings.manage')}: ${household.name}`}
            >
              {t('settings.manage')}
            </RowButton>
            <MoreMenuButton
              label={t('settingsPage.household.moreActions', {
                name: household.name,
              })}
              items={menuItems}
            />
          </>
        ) : (
          <RowButton
            onClick={() => onSwitch(household)}
            disabled={switching}
            ariaLabel={`${t('settings.switchHousehold')}: ${household.name}`}
          >
            {t('settings.switchHousehold')}
          </RowButton>
        )
      }
    />
  )
}

export default HouseholdRow
