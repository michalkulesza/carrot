import { useTranslation } from 'react-i18next'
import { useDebouncedAnnounce } from './useDebouncedAnnounce'

/** Announces "N of M recipes" as filters change the list (all screen sizes, unlike the desktop-only filter strip). */
export const useAnnounceResultCount = (
  shown: number,
  total: number,
  activeFilterCount: number,
  loading: boolean
) => {
  const { t } = useTranslation()
  useDebouncedAnnounce(
    !loading && activeFilterCount > 0
      ? t('recipes.shownOfTotal', { shown, total })
      : null
  )
}
