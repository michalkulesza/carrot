import { useTranslation } from 'react-i18next'

interface RegionErrorFallbackProps {
  className?: string
  onRetry: () => void
}

const RegionErrorFallback = ({
  className = '',
  onRetry,
}: RegionErrorFallbackProps) => {
  const { t } = useTranslation()
  const containerClassName = `flex flex-col items-center justify-center gap-2 p-4 text-center ${className}`

  return (
    <div role="alert" className={containerClassName}>
      <p className="text-sm text-ink">{t('common.somethingWentWrong')}</p>
      <button
        type="button"
        className="rounded-lg px-3 py-1.5 text-sm text-action-ink hover:bg-control focus-visible:outline-2 focus-visible:outline-action"
        onClick={onRetry}
      >
        {t('common.tryAgain')}
      </button>
    </div>
  )
}

export default RegionErrorFallback
