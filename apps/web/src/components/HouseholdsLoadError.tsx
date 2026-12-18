import { useTranslation } from 'react-i18next'
import { FOCUS_RING } from '../utils/focusRing'

interface HouseholdsLoadErrorProps {
  className?: string
  onRetry: () => void
}

const HouseholdsLoadError = ({
  className = '',
  onRetry,
}: HouseholdsLoadErrorProps) => {
  const { t } = useTranslation()

  return (
    <div
      role="alert"
      className={`flex flex-wrap items-center justify-between gap-2 text-sm ${className}`}
    >
      <p className="text-ink-secondary">{t('households.loadFailed')}</p>
      <button
        type="button"
        onClick={onRetry}
        className={`cursor-pointer rounded-lg px-3 py-1.5 font-medium text-action-ink hover:bg-control ${FOCUS_RING}`}
      >
        {t('common.tryAgain')}
      </button>
    </div>
  )
}

export default HouseholdsLoadError
