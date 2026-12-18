import { useTranslation } from 'react-i18next'
import SearchFieldIcon from '../RecipeSearch/SearchFieldIcon'

/** Decorative twin of the `RecipeSearch` field: the sparkle icon and the real placeholder, inert. */
const SearchFieldSkeleton = () => {
  const { t } = useTranslation()

  return (
    <div className="relative flex w-full items-center">
      <SearchFieldIcon hasQuery={false} />
      <p className="h-11 w-full truncate rounded-panel bg-surface-raised pl-10 pr-11 text-sm leading-11 text-ink-tertiary shadow-search-field">
        {t('search.placeholder')}
      </p>
    </div>
  )
}

export default SearchFieldSkeleton
