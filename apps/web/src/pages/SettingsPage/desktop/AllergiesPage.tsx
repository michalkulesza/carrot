import { Trans, useTranslation } from 'react-i18next'
import type { AllergenRecheckStatus } from '@carrot/shared/types'
import {
  ALLERGEN_KEYS,
  INTOLERANCE_KEYS,
} from '@carrot/shared/utils/allergenKeys'
import { useHousehold } from '../../../context/HouseholdContext'
import CountPill from '../CountPill'
import { useAllergenAutosave } from '../useAllergenAutosave'
import AllergenChips from './AllergenChips'
import SubPageLayout from './SubPageLayout'

interface AllergiesPageProps {
  allergens: string[]
  checksQueued: boolean
  recheckStatus: AllergenRecheckStatus | null
  onSave: (data: string[]) => Promise<void>
}

const AllergiesPage = ({
  allergens,
  checksQueued,
  recheckStatus,
  onSave,
}: AllergiesPageProps) => {
  const { t } = useTranslation()
  const { activeHousehold } = useHousehold()
  const { predefined, toggle } = useAllergenAutosave(allergens, onSave)
  const allergenCount = ALLERGEN_KEYS.filter((key) =>
    predefined.includes(key)
  ).length
  const intoleranceCount = INTOLERANCE_KEYS.filter((key) =>
    predefined.includes(key)
  ).length
  const status = checksQueued ? recheckStatus : null

  return (
    <SubPageLayout title={t('settings.allergiesTitle')}>
      <p className="rounded-2xl bg-allergen px-4 py-3 text-meta-lg leading-relaxed text-allergen-ink">
        {activeHousehold ? (
          <Trans
            i18nKey="settings.allergenNoticeHousehold"
            values={{ name: activeHousehold.name }}
            components={{ b: <strong /> }}
          />
        ) : (
          t('settings.allergenNoticePersonal')
        )}
      </p>

      <section className="flex flex-col gap-3 rounded-card border border-line bg-surface-raised p-5 shadow-segment">
        <h2 className="flex items-center gap-2 text-body font-extrabold">
          {t('settings.allergensEu14')}
          <CountPill count={allergenCount} />
        </h2>
        <AllergenChips
          keys={ALLERGEN_KEYS}
          groupLabel={t('settings.allergensEu14')}
          namespace="allergens"
          selected={predefined}
          onToggle={toggle}
        />
      </section>

      <section className="flex flex-col gap-3 rounded-card border border-line bg-surface-raised p-5 shadow-segment">
        <h2 className="flex items-center gap-2 text-body font-extrabold">
          {t('settings.intolerances')}
          <CountPill count={intoleranceCount} />
        </h2>
        <p className="text-meta text-ink-tertiary">
          {t('settingsPage.allergies.intoleranceExplain')}
        </p>
        <AllergenChips
          keys={INTOLERANCE_KEYS}
          groupLabel={t('settings.intolerances')}
          namespace="intolerances"
          selected={predefined}
          onToggle={toggle}
        />
      </section>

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
