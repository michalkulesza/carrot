import { useTranslation } from 'react-i18next'
import { INTOLERANCE_KEYS } from '@carrot/shared/utils/allergenKeys'
import { normalizeAllergenKey } from '../helpers'

interface HouseholdAllergensProps {
  allergens: string[]
}

/** The household's allergen list, read-only, for members who cannot change it. The caller supplies the heading. */
const HouseholdAllergens = ({ allergens }: HouseholdAllergensProps) => {
  const { t } = useTranslation()

  return (
    <div className="flex flex-col gap-3">
      <p className="text-meta text-ink-tertiary">
        {t('settings.householdAllergensHint')}
      </p>
      {allergens.length === 0 ? (
        <p className="text-meta text-ink-tertiary">
          {t('settings.nothingYet')}
        </p>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {allergens.map((key) => {
            const namespace = INTOLERANCE_KEYS.includes(key)
              ? 'intolerances'
              : 'allergens'

            return (
              <li
                key={key}
                className="inline-flex min-h-9 max-w-full items-center break-words rounded-full border border-transparent bg-allergen px-3.5 py-1 text-meta font-bold text-allergen-ink"
              >
                {t(`${namespace}.${normalizeAllergenKey(key)}`, {
                  defaultValue: key,
                })}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

export default HouseholdAllergens
