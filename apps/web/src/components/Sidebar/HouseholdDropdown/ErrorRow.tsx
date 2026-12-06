import { useTranslation } from 'react-i18next'
import { AlertCircle } from 'react-feather'
import { ITEM_CLASS } from './helpers'

interface ErrorRowProps {
  onRetry: () => void
}

const ErrorRow = ({ onRetry }: ErrorRowProps) => {
  const { t } = useTranslation()

  return (
    <div className="flex items-center gap-2.5 px-2 py-1.5">
      <AlertCircle
        size={16}
        aria-hidden="true"
        className="mx-[6px] shrink-0 text-danger"
      />
      <span role="alert" className="flex-1 text-sm text-ink">
        {t('households.loadFailed')}
      </span>
      <button
        type="button"
        role="menuitem"
        onClick={onRetry}
        className={`${ITEM_CLASS} !w-auto shrink-0 font-semibold`}
      >
        {t('common.tryAgain')}
      </button>
    </div>
  )
}

export default ErrorRow
