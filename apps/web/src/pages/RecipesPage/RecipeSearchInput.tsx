import { Search, X } from 'react-feather'
import { AnimatePresence } from 'framer-motion'
import { useTranslation } from 'react-i18next'
import type { ReactNode } from 'react'

interface RecipeSearchInputProps {
  searchQuery: string
  isSemanticLoading?: boolean
  searchOverlay?: ReactNode
  onSearchQueryChange: (value: string) => void
}

const RecipeSearchInput = ({
  searchQuery,
  isSemanticLoading = false,
  searchOverlay,
  onSearchQueryChange,
}: RecipeSearchInputProps) => {
  const { t } = useTranslation()

  return (
    <div className="relative flex items-center w-full">
      <Search className="absolute left-3 w-4 h-4 text-ink-tertiary pointer-events-none" />
      <input
        type="text"
        value={searchQuery}
        onChange={(e) => onSearchQueryChange(e.target.value)}
        placeholder={t('recipes.searchPlaceholder')}
        className="w-full pl-9 pr-8 py-2 text-sm rounded-full bg-surface-raised border border-line focus:outline-none focus:ring-2 focus:ring-action/30 placeholder:text-ink-tertiary"
      />
      {isSemanticLoading && (
        <span
          className="absolute right-8 h-3 w-3 rounded-full border-2 border-line-strong border-t-action animate-spin"
          aria-label={t('recipes.semanticSearchLoading')}
        />
      )}
      {searchQuery && (
        <button
          type="button"
          onClick={() => onSearchQueryChange('')}
          className="absolute right-3 text-ink-tertiary hover:text-ink-secondary transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      )}
      <AnimatePresence>{searchOverlay}</AnimatePresence>
    </div>
  )
}

export default RecipeSearchInput
