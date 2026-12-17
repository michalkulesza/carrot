import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import SearchResultThumb from './SearchResultThumb'
import {
  buildMetaLine,
  highlightTitle,
  keepInputFocus,
  type SearchResult,
} from './helpers'

interface SearchResultItemProps {
  id: string
  result: SearchResult
  query: string
  active: boolean
  showAddedBy: boolean
  onSelect: (result: SearchResult) => void
}

const SearchResultItem = ({
  id,
  result,
  query,
  active,
  showAddedBy,
  onSelect,
}: SearchResultItemProps) => {
  const { t } = useTranslation()
  const { recipe, kind } = result

  const handleClick = useCallback(() => onSelect(result), [onSelect, result])

  const titleParts =
    kind === 'match'
      ? highlightTitle(recipe.title, query)
      : [{ text: recipe.title, highlighted: false }]
  const meta = buildMetaLine(result, t, showAddedBy)
  const rowClassName = `flex items-center gap-3 px-2.5 py-2 rounded-xl cursor-pointer transition-colors motion-reduce:transition-none hover:bg-overlay-hover ${active ? 'bg-overlay-hover' : ''}`

  return (
    // Combobox option: focus stays in the input (aria-activedescendant) and the
    // input's keydown handler selects the active option, so no key/focus handling here.
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/interactive-supports-focus
    <div
      id={id}
      role="option"
      aria-selected={active}
      onMouseDown={keepInputFocus}
      onClick={handleClick}
      className={rowClassName}
    >
      <SearchResultThumb url={recipe.thumbnail_url} />
      <div className="flex flex-col gap-px flex-1 min-w-0">
        <p className="text-sm text-ink-body truncate">
          {titleParts.map((part, i) =>
            part.highlighted ? (
              <mark
                key={i}
                className="font-bold text-ink bg-transparent bg-[linear-gradient(transparent_62%,var(--color-search-highlight)_62%)]"
              >
                {part.text}
              </mark>
            ) : (
              <span key={i}>{part.text}</span>
            )
          )}
        </p>
        {meta && <p className="text-xs text-ink-tertiary truncate">{meta}</p>}
      </div>
    </div>
  )
}

export default SearchResultItem
