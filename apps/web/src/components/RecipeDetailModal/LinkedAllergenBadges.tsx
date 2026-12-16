import { useTranslation } from 'react-i18next'
import {
  matchesActiveAllergen,
  normalizeAllergenKey,
} from '@carrot/shared/utils/allergenKeys'

interface LinkedAllergenBadgesProps {
  allergens: string[] | null | undefined
  activeAllergens: string[]
  pill?: boolean
}

const LinkedAllergenBadges = ({
  allergens,
  activeAllergens,
  pill = false,
}: LinkedAllergenBadgesProps) => {
  const { t } = useTranslation()
  const matched = (allergens ?? []).filter((allergen) =>
    matchesActiveAllergen(allergen, activeAllergens)
  )

  return matched.map((allergen) => {
    const label = t(`allergens.${normalizeAllergenKey(allergen)}`, {
      defaultValue: allergen,
    })

    return (
      <span
        key={allergen}
        title={`${t('recipes.fromLinkedRecipe')}: ${label}`}
        role="img"
        aria-label={`${t('recipes.fromLinkedRecipe')}: ${label}`}
        className={
          pill
            ? 'flex shrink-0 items-center rounded-full bg-note px-2 py-0.5 text-xs font-bold whitespace-nowrap text-allergen-ink'
            : 'flex shrink-0 items-center gap-1 rounded-md border border-allergen-ink/40 bg-allergen px-2 py-0.5 text-xs font-medium whitespace-nowrap text-allergen-ink'
        }
      >
        {pill ? label.toLowerCase() : `⚠ ${label}`}
      </span>
    )
  })
}

export default LinkedAllergenBadges
