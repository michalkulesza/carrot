import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { usePreferences } from '@carrot/shared/hooks/usePreferences'
import type { UserPreferences } from '@carrot/shared/types'
import { ICON_CART } from './icons'
import RowSwitch from './RowSwitch'
import SettingsCard from './SettingsCard'
import SettingsRow from './SettingsRow'
import SettingsSection from './SettingsSection'

interface ShoppingCardProps {
  preferences: UserPreferences | null
}

const ShoppingCard = ({ preferences }: ShoppingCardProps) => {
  const { t } = useTranslation()
  const { mutate: updatePreferences } = usePreferences().update

  const handleChange = useCallback(
    (value: boolean) =>
      updatePreferences({ show_completed_shopping_items: value }),
    [updatePreferences]
  )

  return (
    <SettingsSection id="shopping" label={t('settings.shoppingList')}>
      <SettingsCard>
        <SettingsRow
          iconPath={ICON_CART}
          title={t('settings.showCompletedShoppingItems')}
          sub={t('settings.showCompletedShoppingItemsDesc')}
          trailing={
            <RowSwitch
              label={t('settings.showCompletedShoppingItems')}
              isSelected={preferences?.show_completed_shopping_items ?? false}
              onChange={handleChange}
            />
          }
        />
      </SettingsCard>
    </SettingsSection>
  )
}

export default ShoppingCard
