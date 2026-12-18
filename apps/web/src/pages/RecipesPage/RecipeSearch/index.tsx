import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FocusEvent,
  type KeyboardEvent,
} from 'react'
import { X } from 'react-feather'
import { AnimatePresence } from 'framer-motion'
import { useTranslation } from 'react-i18next'
import SearchPanel from './SearchPanel'
import SearchFieldIcon from './SearchFieldIcon'
import type { RecipeSearchState } from './useRecipeSearch'
import { FIELD_FOCUS_RING } from '../../../utils/focusRing'
import { useDebouncedAnnounce } from '../useDebouncedAnnounce'
import {
  getSearchPanelState,
  keepInputFocus,
  type SearchResult,
} from './helpers'

interface RecipeSearchProps {
  search: RecipeSearchState
  recipeCount: number
  /** The recipe list is still loading: no results yet, but not "no match" either. */
  loading: boolean
  searchQuery: string
  showAddedBy: boolean
  onSearchQueryChange: (value: string) => void
  onSelectResult: (result: SearchResult) => void
  /** Increment to focus the field and show its results panel (e.g. after the query is set externally). */
  focusRequest?: number
}

// Matches rendered before "show all"; keeps big libraries from mounting hundreds of rows per keystroke.
const MATCH_LIMIT = 20

const RecipeSearch = ({
  search,
  recipeCount,
  loading,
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
  const [showAll, setShowAll] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const [seenFocusRequest, setSeenFocusRequest] = useState(0)
  if (seenFocusRequest !== focusRequest) {
    setSeenFocusRequest(focusRequest)
    if (focusRequest !== 0) setOpen(true)
  }
  useEffect(() => {
    if (focusRequest === 0) return
    inputRef.current?.focus()
  }, [focusRequest])

  const { matches, aiMatches, isAiEnabled, isAiLoading, isAiError, retryAi } =
    search
  const shownMatches = useMemo(
    () => (showAll ? matches : matches.slice(0, MATCH_LIMIT)),
    [showAll, matches]
  )
  const options = useMemo(
    () => (isAiLoading ? shownMatches : [...shownMatches, ...aiMatches]),
    [isAiLoading, shownMatches, aiMatches]
  )

  const hasQuery = searchQuery.trim().length > 0
  // While the list loads there is nothing to match yet: stay closed instead of claiming "no match".
  const panelVisible = open && hasQuery && !loading
  const { hasListbox } = getSearchPanelState(
    matches.length,
    aiMatches.length,
    isAiEnabled,
    isAiLoading
  )
  // Said once typing pauses and the results have settled, not on every keystroke.
  useDebouncedAnnounce(
    !panelVisible || isAiLoading
      ? null
      : options.length > 0
        ? t('a11y.library.searchResults', { count: options.length })
        : t('search.noRecipeCalled', { query: searchQuery.trim() }),
    undefined,
    searchQuery.trim()
  )
  const activeOption = panelVisible ? options[activeIndex] : undefined
  const activeDescendant = activeOption
    ? `${optionIdPrefix}-${activeIndex}`
    : undefined

  const handleChange = useCallback(
    (e: ChangeEvent<HTMLInputElement>) => {
      onSearchQueryChange(e.target.value)
      setShowAll(false)
      setOpen(true)
      setActiveIndex(-1)
    },
    [onSearchQueryChange]
  )

  const handleClear = useCallback(() => {
    onSearchQueryChange('')
    setActiveIndex(-1)
  }, [onSearchQueryChange])

  const handleShowAll = useCallback(() => {
    // The button unmounts; keep focus on the input.
    inputRef.current?.focus()
    setShowAll(true)
  }, [])

  const handleFocus = useCallback(() => setOpen(true), [])
  // The panel stays open while focus moves within the widget, e.g. onto "Try again".
  const handleBlur = useCallback((e: FocusEvent<HTMLDivElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false)
  }, [])

  const handleRetry = useCallback(() => {
    // The button unmounts while the retry loads; keep focus (and the panel) on the input.
    inputRef.current?.focus()
    retryAi()
  }, [retryAi])

  const handleWidgetKeyDown = useCallback(
    (e: KeyboardEvent<HTMLDivElement>) => {
      if (e.key !== 'Escape' || e.target === inputRef.current) return
      e.preventDefault()
      setOpen(false)
      inputRef.current?.focus()
    },
    []
  )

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
    // Wrapper only listens for key events bubbling up from the combobox input.
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions
    <div
      className="relative flex items-center w-full"
      onBlur={handleBlur}
      onKeyDown={handleWidgetKeyDown}
    >
      <SearchFieldIcon hasQuery={hasQuery} />
      <input
        ref={inputRef}
        type="text"
        role="combobox"
        aria-label={t('search.label')}
        aria-expanded={panelVisible && hasListbox}
        aria-controls={panelVisible && hasListbox ? listboxId : undefined}
        aria-autocomplete="list"
        aria-activedescendant={activeDescendant}
        value={searchQuery}
        onChange={handleChange}
        onFocus={handleFocus}
        onKeyDown={handleKeyDown}
        placeholder={t('search.placeholder')}
        autoComplete="off"
        spellCheck={false}
        className={`w-full h-11 pl-10 pr-11 text-input md:text-body text-ink rounded-panel bg-surface-raised shadow-search-field ${FIELD_FOCUS_RING} placeholder:text-sm placeholder:text-ink-tertiary`}
      />
      {hasQuery && (
        <button
          type="button"
          onMouseDown={keepInputFocus}
          onClick={handleClear}
          aria-label={t('search.clear')}
          className="group absolute right-0 flex h-11 w-11 items-center justify-center rounded-full cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
        >
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-control text-ink-secondary transition-colors group-hover:bg-control-hover group-hover:text-ink motion-reduce:transition-none">
            <X className="w-2.75 h-2.75" strokeWidth={3} aria-hidden="true" />
          </span>
        </button>
      )}
      <AnimatePresence>
        {panelVisible && (
          <SearchPanel
            listboxId={listboxId}
            optionIdPrefix={optionIdPrefix}
            matches={shownMatches}
            totalMatches={matches.length}
            onShowAll={handleShowAll}
            aiMatches={aiMatches}
            isAiEnabled={isAiEnabled}
            isAiLoading={isAiLoading}
            isAiError={isAiError}
            onRetryAi={handleRetry}
            recipeCount={recipeCount}
            query={searchQuery}
            activeIndex={activeIndex}
            showAddedBy={showAddedBy}
            onSelect={onSelectResult}
          />
        )}
      </AnimatePresence>
    </div>
  )
}

export default RecipeSearch
