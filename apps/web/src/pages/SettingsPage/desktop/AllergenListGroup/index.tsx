import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import {
  ALLERGEN_KEYS,
  INTOLERANCE_KEYS,
} from '@carrot/shared/utils/allergenKeys'
import SkeletonText from '../../../../components/Skeleton/SkeletonText'
import ControlSkeleton from '../../ControlSkeleton'
import CountPill from '../../CountPill'
import { useAllergenAutosave } from '../../useAllergenAutosave'
import AllergenChips from '../AllergenChips'

interface AllergenListGroupProps {
  /** Names the list (own or household's); null when there is only one list, so no list heading is shown. */
  title: string | null
  notice: ReactNode
  allergens: string[]
  /** The saved list is still unknown. */
  isLoading: boolean
  onSave: (data: string[]) => Promise<void>
  /** Toast text after a save, naming where it went. */
  successMessage?: string
}

/** One editable allergen list: its notice, then the allergens and intolerances cards. */
const AllergenListGroup = ({
  title,
  notice,
  allergens,
  isLoading,
  onSave,
  successMessage,
}: AllergenListGroupProps) => {
  const { t } = useTranslation()
  const { predefined, toggle } = useAllergenAutosave(
    allergens,
    onSave,
    successMessage
  )
  const allergenCount = ALLERGEN_KEYS.filter((key) =>
    predefined.includes(key)
  ).length
  const intoleranceCount = INTOLERANCE_KEYS.filter((key) =>
    predefined.includes(key)
  ).length
  const CardHeading = title ? 'h3' : 'h2'
  const groupLabel = (category: string) =>
    title ? `${title}: ${category}` : category

  return (
    <div className="flex flex-col gap-5">
      {title && (
        <h2 className="text-subtitle font-extrabold tracking-snug">{title}</h2>
      )}
      <p className="rounded-2xl bg-allergen px-4 py-3 text-meta leading-relaxed text-allergen-ink">
        {isLoading ? (
          <>
            <SkeletonText width="w-full" />
            <SkeletonText width="w-2/3" />
          </>
        ) : (
          notice
        )}
      </p>

      <section className="flex flex-col gap-3 rounded-card border border-line bg-surface-raised p-5 shadow-segment">
        <CardHeading className="flex items-center gap-2 text-body font-extrabold">
          {t('settings.allergensEu14')}
          {isLoading ? (
            <ControlSkeleton kind="pill" className="h-5 w-6" />
          ) : (
            <CountPill count={allergenCount} />
          )}
        </CardHeading>
        <AllergenChips
          keys={ALLERGEN_KEYS}
          groupLabel={groupLabel(t('settings.allergensEu14'))}
          namespace="allergens"
          isLoading={isLoading}
          selected={predefined}
          onToggle={toggle}
        />
      </section>

      <section className="flex flex-col gap-3 rounded-card border border-line bg-surface-raised p-5 shadow-segment">
        <CardHeading className="flex items-center gap-2 text-body font-extrabold">
          {t('settings.intolerances')}
          {isLoading ? (
            <ControlSkeleton kind="pill" className="h-5 w-6" />
          ) : (
            <CountPill count={intoleranceCount} />
          )}
        </CardHeading>
        <p className="text-meta text-ink-tertiary">
          {t('settingsPage.allergies.intoleranceExplain')}
        </p>
        <AllergenChips
          keys={INTOLERANCE_KEYS}
          groupLabel={groupLabel(t('settings.intolerances'))}
          namespace="intolerances"
          isLoading={isLoading}
          selected={predefined}
          onToggle={toggle}
        />
      </section>
    </div>
  )
}

export default AllergenListGroup
