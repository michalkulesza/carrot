import { useTranslation } from 'react-i18next'
import PopupSurface from '../../../components/PopupSurface'
import SearchResultItem from './SearchResultItem'
import CarrotAiSection from './CarrotAiSection'
import SearchNoMatch from './SearchNoMatch'
import {
  SECTION_HEADER_CLASS,
  getSearchPanelState,
  keepInputFocus,
  type SearchResult,
} from './helpers'

interface SearchPanelProps {
  listboxId: string
  optionIdPrefix: string
  /** The matches to render; may be fewer than `totalMatches` until "show all". */
  matches: SearchResult[]
  totalMatches: number
  onShowAll: () => void
  aiMatches: SearchResult[]
  isAiEnabled: boolean
  isAiLoading: boolean
  isAiError: boolean
  onRetryAi: () => void
  recipeCount: number
  query: string
  activeIndex: number
  showAddedBy: boolean
  onSelect: (result: SearchResult) => void
}

const SearchPanel = ({
  listboxId,
  optionIdPrefix,
  matches,
  totalMatches,
  onShowAll,
  aiMatches,
  isAiEnabled,
  isAiLoading,
  isAiError,
  onRetryAi,
  recipeCount,
  query,
  activeIndex,
  showAddedBy,
  onSelect,
}: SearchPanelProps) => {
  const { t } = useTranslation()

  const { showAiSection, hasListbox, isEmpty } = getSearchPanelState(
    matches.length,
    aiMatches.length,
    isAiEnabled,
    isAiLoading
  )

  const renderResult = (result: SearchResult, index: number) => (
    <SearchResultItem
      key={`${result.kind}-${result.recipe.id}`}
      id={`${optionIdPrefix}-${index}`}
      result={result}
      query={query}
      active={index === activeIndex}
      showAddedBy={showAddedBy}
      onSelect={onSelect}
    />
  )

  return (
    <PopupSurface className="absolute left-0 right-0 top-full mt-2 z-nav p-2 rounded-card bg-linear-to-b from-panel-from to-panel-to shadow-search-panel backdrop-blur-xl backdrop-saturate-150">
      {hasListbox && (
        <div
          id={listboxId}
          role="listbox"
          aria-label={t('search.label')}
          className="max-h-[60vh] overflow-y-auto"
        >
          {matches.length > 0 && (
            <div role="group" aria-label={t('search.matches')}>
              <div className={SECTION_HEADER_CLASS} aria-hidden="true">
                {t('search.matches')}
                <span className="flex-1" />
                <span className="font-semibold tracking-normal">
                  {totalMatches}
                </span>
              </div>
              {matches.map((result, i) => renderResult(result, i))}
            </div>
          )}
          {matches.length > 0 && showAiSection && (
            <div className="h-px bg-line mx-2.5 my-1.5" />
          )}
          {showAiSection && (
            <CarrotAiSection isLoading={isAiLoading} recipeCount={recipeCount}>
              {aiMatches.map((result, i) =>
                renderResult(result, matches.length + i)
              )}
            </CarrotAiSection>
          )}
        </div>
      )}
      {/* Outside the listbox: a button isn't a valid option. */}
      {totalMatches > matches.length && (
        <button
          type="button"
          onMouseDown={keepInputFocus}
          onClick={onShowAll}
          className="w-full cursor-pointer rounded-control px-2.5 py-2 text-left text-sm font-semibold text-action-ink transition-colors motion-reduce:transition-none hover:bg-control focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-action"
        >
          {t('search.showAll', { count: totalMatches })}
        </button>
      )}
      {/* Outside the listbox so "Try again" can take keyboard focus. */}
      {isEmpty && (
        <SearchNoMatch
          query={query}
          aiFailed={isAiEnabled && isAiError}
          onRetryAi={onRetryAi}
        />
      )}
    </PopupSurface>
  )
}

export default SearchPanel
