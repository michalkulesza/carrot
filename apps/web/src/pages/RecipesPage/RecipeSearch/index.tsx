import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
} from 'react'
import { X } from 'react-feather'
import { AnimatePresence } from 'framer-motion'
import { useTranslation } from 'react-i18next'
import SearchPanel from './SearchPanel'
import SearchFieldIcon from './SearchFieldIcon'
import type { RecipeSearchState } from './useRecipeSearch'
import { keepInputFocus, type SearchResult } from './helpers'

interface RecipeSearchProps {
  search: RecipeSearchState
  recipeCount: number
  searchQuery: string
  showAddedBy: boolean
  onSearchQueryChange: (value: string) => void
  onSelectResult: (result: SearchResult) => void
  /** Increment to focus the field and show its results panel (e.g. after the query is set externally). */
  focusRequest?: number
}

const RecipeSearch = ({
  search,
  recipeCount,
  searchQuery,
  showAddedBy,
  onSearchQueryChange,
  onSelectResult,
  focusRequest = 0,
}: RecipeSearchProps) => {
  const { t } = useTranslation()
  const listboxId = useId()
  const optionIdPrefix = useId()
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (focusRequest === 0) return
    inputRef.current?.focus()
    setOpen(true)
  }, [focusRequest])

  const { matches, aiMatches, isAiEnabled, isAiLoading, isAiError, retryAi } =
    search
  const options = useMemo(
    () => (isAiLoading ? matches : [...matches, ...aiMatches]),
    [isAiLoading, matches, aiMatches]
  )

  const hasQuery = searchQuery.trim().length > 0
  const panelVisible = open && hasQuery
  const activeOption = panelVisible ? options[activeIndex] : undefined
  const activeDescendant = activeOption
    ? `${optionIdPrefix}-${activeIndex}`
    : undefined

  const handleChange = useCallback(
    (e: ChangeEvent<HTMLInputElement>) => {
      onSearchQueryChange(e.target.value)
      setOpen(true)
      setActiveIndex(-1)
    },
    [onSearchQueryChange]
  )

  const handleClear = useCallback(() => {
    onSearchQueryChange('')
    setActiveIndex(-1)
  }, [onSearchQueryChange])

  const handleFocus = useCallback(() => setOpen(true), [])
  const handleBlur = useCallback(() => setOpen(false), [])

  const handleKeyDown = useCallback(
    (e: KeyboardEvent<HTMLInputElement>) => {
      if (e.key === 'Escape') {
        if (panelVisible) setOpen(false)
        else handleClear()

        return
      }
      if (!panelVisible || options.length === 0) return

      switch (e.key) {
        case 'ArrowDown':
          e.preventDefault()
          setActiveIndex((i) => (i + 1) % options.length)
          break
        case 'ArrowUp':
          e.preventDefault()
          setActiveIndex((i) => (i <= 0 ? options.length - 1 : i - 1))
          break
        case 'Enter':
          if (!activeOption) return
          e.preventDefault()
          onSelectResult(activeOption)
          break
      }
    },
    [activeOption, handleClear, onSelectResult, options.length, panelVisible]
  )

  return (
    <div className="relative flex items-center w-full">
      <SearchFieldIcon hasQuery={hasQuery} />
      <input
        ref={inputRef}
        type="text"
        role="combobox"
        aria-label={t('search.label')}
        aria-expanded={panelVisible}
        aria-controls={listboxId}
        aria-autocomplete="list"
        aria-activedescendant={activeDescendant}
        value={searchQuery}
        onChange={handleChange}
        onFocus={handleFocus}
        onBlur={handleBlur}
        onKeyDown={handleKeyDown}
        placeholder={t('search.placeholder')}
        autoComplete="off"
        spellCheck={false}
        className="w-full h-11 pl-10 pr-10 text-[15px] text-ink rounded-[15px] bg-surface-raised shadow-search-field focus:outline-none focus-visible:ring-2 focus-visible:ring-action/30 placeholder:text-[14px] placeholder:text-ink-placeholder"
      />
      {hasQuery && (
        <button
          type="button"
          onMouseDown={keepInputFocus}
          onClick={handleClear}
          aria-label={t('search.clear')}
          className="absolute right-3 flex items-center justify-center w-[22px] h-[22px] rounded-full bg-control text-ink-secondary cursor-pointer hover:bg-control-hover hover:text-ink transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
        >
          <X className="w-[11px] h-[11px]" strokeWidth={3} />
        </button>
      )}
      <AnimatePresence>
        {panelVisible && (
          <SearchPanel
            listboxId={listboxId}
            optionIdPrefix={optionIdPrefix}
            matches={matches}
            aiMatches={aiMatches}
            isAiEnabled={isAiEnabled}
            isAiLoading={isAiLoading}
            isAiError={isAiError}
            onRetryAi={retryAi}
            recipeCount={recipeCount}
            query={searchQuery}
            activeIndex={activeIndex}
            showAddedBy={showAddedBy}
            onSelect={onSelectResult}
            onHover={setActiveIndex}
          />
        )}
      </AnimatePresence>
    </div>
  )
}

export default RecipeSearch
