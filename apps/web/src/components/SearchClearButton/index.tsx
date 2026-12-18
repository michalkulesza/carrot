import type { RefObject } from 'react'
import { X } from 'react-feather'
import { useTranslation } from 'react-i18next'

interface SearchClearButtonProps {
  /** The field being cleared; it keeps (or gets back) focus. */
  inputRef: RefObject<HTMLInputElement | null>
  onClear: () => void
}

/**
 * The "x" at the right edge of a search field. Render it only while the field has text, inside a
 * `relative` wrapper around the input, and give the input `pr-11` so text never runs under it.
 */
const SearchClearButton = ({ inputRef, onClear }: SearchClearButtonProps) => {
  const { t } = useTranslation()

  const handleClick = () => {
    onClear()
    // The button unmounts; without this a keyboard user would lose their place.
    inputRef.current?.focus()
  }

  return (
    <button
      type="button"
      // Pressing the button must not blur the field, which would close an open results panel.
      onMouseDown={(event) => event.preventDefault()}
      onClick={handleClick}
      aria-label={t('search.clear')}
      className="group/clear absolute right-0 top-1/2 flex h-11 w-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full outline-none"
    >
      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-control text-ink-secondary transition-colors group-hover/clear:bg-control-hover group-hover/clear:text-ink group-focus-visible/clear:outline-2 group-focus-visible/clear:outline-offset-2 group-focus-visible/clear:outline-action motion-reduce:transition-none">
        <X className="h-2.75 w-2.75" strokeWidth={3} aria-hidden="true" />
      </span>
    </button>
  )
}

export default SearchClearButton
