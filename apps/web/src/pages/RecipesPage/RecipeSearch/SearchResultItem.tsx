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
  index: number
  active: boolean
  showAddedBy: boolean
  onSelect: (result: SearchResult) => void
  onHover: (index: number) => void
}

const SearchResultItem = ({
  id,
  result,
  query,
  index,
  active,
  showAddedBy,
  onSelect,
  onHover,
}: SearchResultItemProps) => {
  const { t } = useTranslation()
  const { recipe, kind } = result

  const handleClick = useCallback(() => onSelect(result), [onSelect, result])
  const handleMouseEnter = useCallback(() => onHover(index), [onHover, index])

  const titleParts =
    kind === 'match'
      ? highlightTitle(recipe.title, query)
      : [{ text: recipe.title, highlighted: false }]
  const meta = buildMetaLine(result, t, showAddedBy)
  const rowClassName = `flex items-center gap-3 px-2.5 py-2 rounded-xl cursor-pointer transition-colors motion-reduce:transition-none ${active ? 'bg-search-row-active' : ''}`

  return (
    <div
      id={id}
      role="option"
      aria-selected={active}
      onMouseDown={keepInputFocus}
      onMouseEnter={handleMouseEnter}
      onClick={handleClick}
      className={rowClassName}
    >
      <SearchResultThumb url={recipe.thumbnail_url} />
      <div className="flex flex-col gap-px flex-1 min-w-0">
        <p className="text-body-sm-lg text-ink-body truncate">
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
        {meta && (
          <p className="text-caption-lg text-ink-tertiary truncate">{meta}</p>
        )}
      </div>
    </div>
  )
}

export default SearchResultItem
