import { useCallback, useMemo } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { Switch } from '@heroui/react'
import type { AllergenRecheckStatus } from '@carrot/shared/types'
import type { AllergenHousehold } from '@carrot/shared/hooks/useAllergenLists'
import {
  ALLERGEN_KEYS,
  INTOLERANCE_KEYS,
} from '@carrot/shared/utils/allergenKeys'
import { usePreferences } from '@carrot/shared/hooks/usePreferences'
import ControlSkeleton from './ControlSkeleton'
import AllergenSection from './AllergenSection'
import CountPill from './CountPill'
import HouseholdAllergens from './HouseholdAllergens'

interface AllergiesSectionProps {
  /** The user's own list. */
  personal: string[]
  /** The active household and its list; null without one. */
  household: AllergenHousehold | null
  /** Everything avoided for this user: both lists together. */
  avoided: string[]
  /** Describes the allergen lists in the header; also the notice when there is only the user's own list. */
  summaryLabel: string
  /** The allergen lists and the user's role are still unknown. */
  allergensLoading: boolean
  onSavePersonal: (data: string[]) => Promise<void>
  onSaveHousehold: (data: string[]) => Promise<void>
  allergenRecheckStatus: AllergenRecheckStatus | null
  autoSubstitute: boolean
}

const AllergiesSection = ({
  personal,
  household,
  avoided,
  summaryLabel,
  allergensLoading,
  onSavePersonal,
  onSaveHousehold,
  allergenRecheckStatus,
  autoSubstitute,
}: AllergiesSectionProps) => {
  const { t } = useTranslation()
  const { update, isLoading: preferencesLoading } = usePreferences()
  const { mutate: updatePreferences } = update

  const handleAutoSubstituteChange = useCallback(
    (value: boolean) => {
      updatePreferences({ auto_substitute: value })
    },
    [updatePreferences]
  )

  const activeCount = useMemo(
    () =>
      [...ALLERGEN_KEYS, ...INTOLERANCE_KEYS].filter((key) =>
        avoided.includes(key)
      ).length,
    [avoided]
  )

  return (
    <section className="flex flex-col gap-3">
      <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-ink-tertiary">
        {t('settings.allergiesIntolerances')}
        {allergensLoading ? (
          <ControlSkeleton kind="pill" className="h-5 w-6" />
        ) : (
          <CountPill count={activeCount} />
        )}
      </h2>
      <div className="rounded-xl border border-line bg-surface-raised p-4 flex flex-col gap-4">
        {/* The personal list keeps its place (and any pending edit) whatever happens to the household below. */}
        <AllergenSection
          key="personal"
          allergens={personal}
          title={household ? t('settings.allergenListMine') : null}
          notice={household ? t('settings.allergenNoticeMember') : summaryLabel}
          isLoading={allergensLoading}
          onSave={onSavePersonal}
          successMessage={
            household ? t('settings.allergensSavedMine') : undefined
          }
        />
        {household && (
          <div className="border-t border-line pt-4">
            {allergensLoading || household.canEdit ? (
              <AllergenSection
                key={household.id}
                allergens={household.allergens}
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
                isLoading={allergensLoading}
                onSave={onSaveHousehold}
                successMessage={t('settings.allergensSavedHousehold', {
                  name: household.name,
                })}
              />
            ) : (
              <div className="flex flex-col gap-3">
                <h3 className="text-sm font-extrabold">
                  {t('settings.allergenListHousehold', {
                    name: household.name,
                  })}
                </h3>
                <HouseholdAllergens allergens={household.allergens} />
              </div>
            )}
          </div>
        )}
        {allergenRecheckStatus && allergenRecheckStatus.total > 0 && (
          <p className="text-xs text-ink-secondary" role="status">
            {t('settings.allergenChecksBackground')}{' '}
            {allergenRecheckStatus.done
              ? allergenRecheckStatus.failed > 0
                ? t('settings.allergenRecheckFailed', {
                    failed: allergenRecheckStatus.failed,
                  })
                : t('settings.allergenRecheckComplete')
              : t('settings.allergenRecheckProgress', {
                  completed: allergenRecheckStatus.completed,
                  total: allergenRecheckStatus.total,
                })}
          </p>
        )}
        <div className="flex items-center justify-between gap-2 pt-2 border-t border-line">
          <div>
            <p className="text-sm font-medium">
              {t('settings.autoApplySubstitutes')}
            </p>
            <p className="text-xs text-ink-tertiary">
              {t('settings.autoApplySubstitutesDesc')}
            </p>
          </div>
          {preferencesLoading ? (
            <ControlSkeleton kind="switch" />
          ) : (
            <Switch
              size="sm"
              aria-label={t('settings.autoApplySubstitutes')}
              isSelected={autoSubstitute}
              onChange={handleAutoSubstituteChange}
            >
              <Switch.Control>
                <Switch.Thumb />
              </Switch.Control>
            </Switch>
          )}
        </div>
      </div>
    </section>
  )
}

export default AllergiesSection
