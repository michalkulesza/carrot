import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { RECIPES_PATH } from '../routing/routeState'

interface RegionErrorFallbackProps {
  className?: string
  onRetry: () => void
  /** Also offer a link back to the recipe library (page and overlay regions). */
  showBackLink?: boolean
}

const RegionErrorFallback = ({
  className = '',
  onRetry,
  showBackLink = false,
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
      {showBackLink && (
        <Link
          to={RECIPES_PATH}
          className="rounded-lg px-3 py-1.5 text-sm text-action-ink hover:bg-control focus-visible:outline-2 focus-visible:outline-action"
        >
          {t('common.backToRecipes')}
        </Link>
      )}
    </div>
  )
}

export default RegionErrorFallback
