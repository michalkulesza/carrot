import { useTranslation } from 'react-i18next'

interface DesktopErrorProps {
  onRetry: () => void
}

const DesktopError = ({ onRetry }: DesktopErrorProps) => {
  const { t } = useTranslation()

  return (
    <section
      role="alert"
      className="flex flex-col items-center gap-3 rounded-[20px] border border-line bg-surface-raised px-8 py-14 text-center shadow-grid-card"
    >
      <p className="text-sm text-ink-secondary">
        {t('shoppingList.loadFailed')}
      </p>
      <button
        type="button"
        onClick={onRetry}
        className="h-10 cursor-pointer rounded-xl bg-action px-5 text-sm font-extrabold text-action-foreground transition-colors hover:bg-action-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action motion-reduce:transition-none"
      >
        {t('common.tryAgain')}
      </button>
    </section>
  )
}

export default DesktopError
