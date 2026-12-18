import { Trans, useTranslation } from 'react-i18next'
import type { AllergenRecheckStatus } from '@carrot/shared/types'
import type { AllergenHousehold } from '@carrot/shared/hooks/useAllergenLists'
import LoadingAnnouncement from '../LoadingAnnouncement'
import HouseholdAllergens from '../HouseholdAllergens'
import AllergenListGroup from './AllergenListGroup'
import SubPageLayout from './SubPageLayout'

interface AllergiesPageProps {
  /** The user's own list. */
  personal: string[]
  /** The active household and its list; null without one. */
  household: AllergenHousehold | null
  /** The saved lists and the user's role are still unknown. */
  isLoading: boolean
  checksQueued: boolean
  recheckStatus: AllergenRecheckStatus | null
  onSavePersonal: (data: string[]) => Promise<void>
  onSaveHousehold: (data: string[]) => Promise<void>
}

const AllergiesPage = ({
  personal,
  household,
  isLoading,
  checksQueued,
  recheckStatus,
  onSavePersonal,
  onSaveHousehold,
}: AllergiesPageProps) => {
  const { t } = useTranslation()
  const status = checksQueued ? recheckStatus : null

  return (
    <SubPageLayout title={t('settings.allergiesTitle')}>
      {isLoading && <LoadingAnnouncement />}

      <div className="flex flex-col gap-12">
        {/* The personal list keeps its place (and any pending edit) whatever happens to the household below. */}
        <AllergenListGroup
          key="personal"
          title={household ? t('settings.allergenListMine') : null}
          notice={
            household
              ? t('settings.allergenNoticeMember')
              : t('settings.allergenNoticePersonal')
          }
          allergens={personal}
          isLoading={isLoading}
          onSave={onSavePersonal}
          successMessage={
            household ? t('settings.allergensSavedMine') : undefined
          }
        />

        {household &&
          (isLoading || household.canEdit ? (
            <AllergenListGroup
              key={household.id}
              title={t('settings.allergenListHousehold', {
                name: household.name,
              })}
              notice={
                <Trans
                  i18nKey="settings.allergenNoticeHousehold"
                  values={{ name: household.name }}
                  components={{ b: <strong /> }}
                />
              }
              allergens={household.allergens}
              isLoading={isLoading}
              onSave={onSaveHousehold}
              successMessage={t('settings.allergensSavedHousehold', {
                name: household.name,
              })}
            />
          ) : (
            <div className="flex flex-col gap-5">
              <h2 className="text-subtitle font-extrabold tracking-snug">
                {t('settings.allergenListHousehold', { name: household.name })}
              </h2>
              <section className="rounded-card border border-line bg-surface-raised p-5 shadow-segment">
                <HouseholdAllergens allergens={household.allergens} />
              </section>
            </div>
          ))}
      </div>

      {status && status.total > 0 && (
        <p className="text-meta text-ink-secondary" role="status">
          {t('settings.allergenChecksBackground')}{' '}
          {status.done
            ? status.failed > 0
              ? t('settings.allergenRecheckFailed', { failed: status.failed })
              : t('settings.allergenRecheckComplete')
            : t('settings.allergenRecheckProgress', {
                completed: status.completed,
                total: status.total,
              })}
        </p>
      )}
    </SubPageLayout>
  )
}

export default AllergiesPage
