import { useCallback, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Switch } from '@heroui/react'
import type { AllergenRecheckStatus } from '@carrot/shared/types'
import {
  ALLERGEN_KEYS,
  INTOLERANCE_KEYS,
} from '@carrot/shared/utils/allergenKeys'
import { usePreferences } from '@carrot/shared/hooks/usePreferences'
import ControlSkeleton from './ControlSkeleton'
import AllergenSection from './AllergenSection'
import CountPill from './CountPill'

interface AllergiesSectionProps {
  remountKey: string
  allergens: string[]
  scopeLabel: string
  /** The allergen list and its scope are still unknown. */
  allergensLoading: boolean
  onSaveAllergens: (data: string[]) => Promise<void>
  allergenRecheckStatus: AllergenRecheckStatus | null
  autoSubstitute: boolean
}

const AllergiesSection = ({
  remountKey,
  allergens,
  scopeLabel,
  allergensLoading,
  onSaveAllergens,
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
        allergens.includes(key)
      ).length,
    [allergens]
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
        <AllergenSection
          key={remountKey}
          allergens={allergens}
          scopeLabel={scopeLabel}
          isLoading={allergensLoading}
          onSave={onSaveAllergens}
        />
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
