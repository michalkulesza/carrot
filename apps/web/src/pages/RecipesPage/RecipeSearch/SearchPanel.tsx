import { useTranslation } from 'react-i18next'
import PopupSurface from '../../../components/PopupSurface'
import SearchResultItem from './SearchResultItem'
import CarrotAiSection from './CarrotAiSection'
import SearchNoMatch from './SearchNoMatch'
import {
  SECTION_HEADER_CLASS,
  getSearchPanelState,
  type SearchResult,
} from './helpers'

interface SearchPanelProps {
  listboxId: string
  optionIdPrefix: string
  matches: SearchResult[]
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
    <PopupSurface className="absolute left-0 right-0 top-full mt-2 z-40 p-2 rounded-card bg-linear-to-b from-search-panel-from to-search-panel-to shadow-search-panel backdrop-blur-xl backdrop-saturate-150">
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
                  {matches.length}
                </span>
              </div>
              {matches.map((result, i) => renderResult(result, i))}
            </div>
          )}
          {matches.length > 0 && showAiSection && (
            <div className="h-px bg-divider mx-2.5 my-1.5" />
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
