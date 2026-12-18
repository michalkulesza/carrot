import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { ALLERGEN_KEYS, INTOLERANCE_KEYS, allergenShortLabel } from '@carrot/shared/utils/allergenKeys'

const AVOID_SEPARATOR = ', '

export const useAvoidText = (selected: string[]) => {
  const { t } = useTranslation()

  return useMemo(
    () =>
      [
        ...ALLERGEN_KEYS.filter((key) => selected.includes(key)).map((key) => allergenShortLabel(t, 'allergens', key)),
        ...INTOLERANCE_KEYS.filter((key) => selected.includes(key)).map((key) => allergenShortLabel(t, 'intolerances', key)),
      ].join(AVOID_SEPARATOR),
    [selected, t],
  )
}
