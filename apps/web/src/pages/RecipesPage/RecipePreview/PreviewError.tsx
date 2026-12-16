import { useTranslation } from 'react-i18next'

interface PreviewErrorProps {
  onRetry: () => void
}

const PreviewError = ({ onRetry }: PreviewErrorProps) => {
  const { t } = useTranslation()

  return (
    <div
      role="alert"
      className="flex flex-col items-center gap-3 rounded-popup border border-line bg-surface-raised px-6 py-10 text-center"
    >
      <p className="text-sm text-ink">{t('preview.loadFailed')}</p>
      <button
        type="button"
        onClick={onRetry}
        className="h-10 cursor-pointer rounded-control bg-action px-4 text-sm font-semibold text-action-foreground transition-colors hover:bg-action-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action motion-reduce:transition-none"
      >
        {t('common.tryAgain')}
      </button>
    </div>
  )
}

export default PreviewError
