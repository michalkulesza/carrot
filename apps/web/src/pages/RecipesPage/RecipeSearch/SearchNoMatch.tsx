import { useTranslation } from 'react-i18next'
import SparkleIcon from './SparkleIcon'
import { keepInputFocus } from './helpers'

interface SearchNoMatchProps {
  query: string
  aiFailed: boolean
  onRetryAi: () => void
}

const SearchNoMatch = ({ query, aiFailed, onRetryAi }: SearchNoMatchProps) => {
  const { t } = useTranslation()
  const offline = typeof navigator !== 'undefined' && !navigator.onLine

  return (
    <div className="flex flex-col items-center gap-3 px-4 py-8 text-center">
      <p className="text-sm font-semibold text-ink">
        {t('search.noRecipeCalled', { query: query.trim() })}
      </p>
      {aiFailed && (
        <>
          <p className="flex items-center gap-1.5 text-[13px] text-ink-tertiary">
            <SparkleIcon className="w-[13px] h-[13px] shrink-0" />
            {offline ? t('search.offline') : t('search.aiFailed')}
          </p>
          <button
            type="button"
            onMouseDown={keepInputFocus}
            onClick={onRetryAi}
            className="h-9 rounded-xl bg-control px-4 text-[13px] font-semibold text-ink cursor-pointer transition-colors motion-reduce:transition-none hover:bg-control-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
          >
            {t('search.tryAgain')}
          </button>
        </>
      )}
    </div>
  )
}

export default SearchNoMatch
