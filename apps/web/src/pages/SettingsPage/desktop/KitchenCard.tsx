import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import type { UserPreferences } from '@carrot/shared/types'
import {
  ALLERGEN_KEYS,
  INTOLERANCE_KEYS,
} from '@carrot/shared/utils/allergenKeys'
import { usePreferences } from '@carrot/shared/hooks/usePreferences'
import { ICON_LIST, ICON_SHIELD, ICON_SPARK } from './icons'
import RowSwitch from './RowSwitch'
import SettingsCard from './SettingsCard'
import SettingsRow from './SettingsRow'
import SettingsSection from './SettingsSection'

interface KitchenCardProps {
  preferences: UserPreferences | null
  allergens: string[]
  scopeLabel: string
}

const KitchenCard = ({
  preferences,
  allergens,
  scopeLabel,
}: KitchenCardProps) => {
  const { t } = useTranslation()
  const { mutate: updatePreferences } = usePreferences().update
  const avoided = [...ALLERGEN_KEYS, ...INTOLERANCE_KEYS].filter((key) =>
    allergens.includes(key)
  ).length
  const aisles = (preferences?.shopping_categories ?? []).filter(
    (category) => category !== 'other'
  ).length

  const handleAutoSubstitute = useCallback(
    (value: boolean) => updatePreferences({ auto_substitute: value }),
    [updatePreferences]
  )

  return (
    <SettingsSection id="kitchen" label={t('settings.kitchen')}>
      <SettingsCard>
        <SettingsRow
          iconPath={ICON_SHIELD}
          title={t('settings.allergiesIntolerances')}
          sub={scopeLabel}
          to="/settings/allergies"
          trailing={
            avoided > 0 ? (
              <span className="shrink-0 rounded-full bg-allergen px-2.5 py-0.5 text-[12px] font-bold text-allergen-ink">
                {t('settings.avoidedCount', { count: avoided })}
              </span>
            ) : undefined
          }
        />
        <SettingsRow
          iconPath={ICON_LIST}
          title={t('settings.shoppingCategories')}
          sub={t('settingsPage.kitchen.categoriesSub')}
          to="/settings/categories"
          trailing={
            <span className="shrink-0 text-[13px] font-semibold text-ink-tertiary">
              {t('settingsPage.kitchen.aislesCount', { count: aisles })}
            </span>
          }
        />
        <SettingsRow
          iconPath={ICON_SPARK}
          title={t('settings.autoApplySubstitutes')}
          sub={t('settings.autoApplySubstitutesDesc')}
          trailing={
            <RowSwitch
              label={t('settings.autoApplySubstitutes')}
              isSelected={preferences?.auto_substitute ?? false}
              onChange={handleAutoSubstitute}
            />
          }
        />
      </SettingsCard>
    </SettingsSection>
  )
}

export default KitchenCard
