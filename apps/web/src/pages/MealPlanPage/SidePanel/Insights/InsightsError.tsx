import { useTranslation } from 'react-i18next'

interface InsightsErrorProps {
  onRetry: () => void
}

const InsightsError = ({ onRetry }: InsightsErrorProps) => {
  const { t } = useTranslation()

  return (
    <div
      role="alert"
      className="flex items-center justify-between gap-3 rounded-xl bg-surface-card px-3 py-2.5 text-[13px] text-ink-secondary"
    >
      <span>{t('mealPlan.panel.loadError')}</span>
      <button
        type="button"
        onClick={onRetry}
        className="cursor-pointer rounded-lg px-2.5 py-1 text-[12.5px] font-bold text-action-ink transition-colors hover:bg-control-hover focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-action motion-reduce:transition-none"
      >
        {t('mealPlan.panel.retry')}
      </button>
    </div>
  )
}

export default InsightsError
