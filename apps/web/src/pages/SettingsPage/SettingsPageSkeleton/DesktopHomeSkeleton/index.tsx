import { useTranslation } from 'react-i18next'
import ContextMenuIcon from '../../../../components/ContextMenu/ContextMenuIcon'
import Skeleton from '../../../../components/Skeleton'
import SkeletonText from '../../../../components/Skeleton/SkeletonText'
import ControlSkeleton from '../../ControlSkeleton'
import {
  ICON_BELL,
  ICON_CALENDAR,
  ICON_CART,
  ICON_CHEVRON,
  ICON_CLOCK,
  ICON_GLOBE,
  ICON_LIST,
  ICON_PLUS,
  ICON_SHIELD,
  ICON_SPARK,
  ICON_SUN,
  ICON_UNITS,
  ICON_USERS,
} from '../../desktop/icons'
import RowButtonShape from '../../desktop/RowButtonShape'
import SettingsRow from '../../desktop/SettingsRow'
import SettingsRowSkeleton from '../../desktop/SettingsRowSkeleton'
import SettingsSectionSkeleton from '../../desktop/SettingsSectionSkeleton'

const STAT_LABEL_KEYS = [
  'settings.recipesLabel',
  'settings.ingredientsLabel',
  'settings.avgKcal',
]

const Chevron = () => (
  <ContextMenuIcon
    path={ICON_CHEVRON}
    size={16}
    className="text-ink-tertiary"
  />
)

/**
 * Desktop main page while the data loads. Row icons, titles and static sub-lines are real text (inert rows);
 * only what depends on data is a placeholder.
 */
const DesktopHomeSkeleton = () => {
  const { t } = useTranslation()

  return (
    <div className="mx-auto flex max-w-settings flex-col gap-7 px-7 pb-12 pt-6 text-ink">
      <p className="text-display font-extrabold tracking-display">
        {t('settings.title')}
      </p>
      <div className="rounded-card border border-line bg-surface-raised p-5 shadow-segment">
        <div className="flex items-center gap-4">
          <Skeleton className="size-14 shrink-0 rounded-full" />
          <div className="min-w-0 flex-1">
            <SkeletonText
              className="text-subtitle font-extrabold"
              width="w-32"
            />
            <SkeletonText className="text-meta" width="w-48" />
          </div>
          <RowButtonShape>{t('settingsPage.editProfile')}</RowButtonShape>
          <RowButtonShape tone="accent">
            {t('settings.myRecipes')}
          </RowButtonShape>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-3">
          {STAT_LABEL_KEYS.map((key) => (
            <div
              key={key}
              className="flex flex-col gap-0.5 rounded-2xl bg-control px-4 py-3"
            >
              <SkeletonText
                className="text-title font-extrabold tracking-title"
                width="w-10"
                tone="sidebar"
              />
              <span className="text-xs font-semibold text-ink-tertiary">
                {t(key)}
              </span>
            </div>
          ))}
        </div>
      </div>

      <SettingsSectionSkeleton label={t('settings.households')}>
        <SettingsRowSkeleton withButton />
        <div className="flex flex-wrap items-center gap-2 px-4.5 py-3">
          <RowButtonShape>
            <ContextMenuIcon path={ICON_PLUS} size={14} />
            {t('settings.newHouseholdButton')}
          </RowButtonShape>
          <RowButtonShape>
            <ContextMenuIcon path={ICON_USERS} size={14} />
            {t('settings.joinWithCode')}
          </RowButtonShape>
        </div>
      </SettingsSectionSkeleton>

      <SettingsSectionSkeleton label={t('settings.kitchen')}>
        <SettingsRow
          iconPath={ICON_SHIELD}
          title={t('settings.allergiesIntolerances')}
          sub={<SkeletonText width="w-32" />}
          trailing={
            <>
              <ControlSkeleton kind="pill" />
              <Chevron />
            </>
          }
        />
        <SettingsRow
          iconPath={ICON_LIST}
          title={t('settings.shoppingCategories')}
          sub={t('settingsPage.kitchen.categoriesSub')}
          trailing={
            <>
              <SkeletonText className="text-meta" width="w-14" />
              <Chevron />
            </>
          }
        />
        <SettingsRow
          iconPath={ICON_SPARK}
          title={t('settings.autoApplySubstitutes')}
          sub={t('settings.autoApplySubstitutesDesc')}
          trailing={<ControlSkeleton kind="switch" />}
        />
      </SettingsSectionSkeleton>

      <SettingsSectionSkeleton label={t('settings.preferences')}>
        <SettingsRow
          iconPath={ICON_UNITS}
          title={t('settings.units')}
          trailing={<ControlSkeleton kind="segmented" />}
        />
        <SettingsRow
          iconPath={ICON_GLOBE}
          title={t('settings.language')}
          trailing={<ControlSkeleton kind="select" />}
        />
        <SettingsRow
          iconPath={ICON_CALENDAR}
          title={t('settings.weekStartsOn')}
          sub={t('settingsPage.preferences.weekStartsSub')}
          trailing={<ControlSkeleton kind="select" />}
        />
        <SettingsRow
          iconPath={ICON_SUN}
          title={t('settings.look')}
          trailing={<ControlSkeleton kind="segmented" />}
        />
        <SettingsRow
          iconPath={ICON_BELL}
          title={t('settings.householdNotifications')}
          sub={t('settings.householdNotificationsDesc')}
          trailing={<ControlSkeleton kind="switch" />}
        />
        <SettingsRow
          iconPath={ICON_CLOCK}
          title={t('settings.timers')}
          sub={t('timers.noTimers')}
          trailing={<Chevron />}
        />
      </SettingsSectionSkeleton>

      <SettingsSectionSkeleton label={t('settings.shoppingList')}>
        <SettingsRow
          iconPath={ICON_CART}
          title={t('settings.showCompletedShoppingItems')}
          sub={t('settings.showCompletedShoppingItemsDesc')}
          trailing={<ControlSkeleton kind="switch" />}
        />
      </SettingsSectionSkeleton>
    </div>
  )
}

export default DesktopHomeSkeleton
