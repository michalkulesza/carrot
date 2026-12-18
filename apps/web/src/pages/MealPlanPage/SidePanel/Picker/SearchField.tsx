import { useRef } from 'react'
import { Search } from 'react-feather'
import { useTranslation } from 'react-i18next'
import SearchClearButton from '../../../../components/SearchClearButton'

interface SearchFieldProps {
  value: string
  onChange: (value: string) => void
}

const SearchField = ({ value, onChange }: SearchFieldProps) => {
  const { t } = useTranslation()
  const inputRef = useRef<HTMLInputElement>(null)
  const label = t('mealPlan.dishSearchPlaceholder')

  return (
    <div className="relative">
      <Search
        size={16}
        aria-hidden="true"
        className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-tertiary"
      />
      <input
        ref={inputRef}
        type="text"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={label}
        aria-label={label}
        maxLength={200}
        autoFocus
        className="h-10.5 w-full rounded-thumb bg-surface-card pl-10 pr-11 text-input md:text-sm text-ink placeholder:text-ink-tertiary transition-shadow motion-reduce:transition-none ring-1 ring-inset ring-input-border hover:ring-ink-tertiary focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-action"
      />
      {value !== '' && (
        <SearchClearButton inputRef={inputRef} onClear={() => onChange('')} />
      )}
    </div>
  )
}

export default SearchField
