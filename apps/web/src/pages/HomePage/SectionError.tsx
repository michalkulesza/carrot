import { useTranslation } from 'react-i18next'
import { CARD, FOCUS_RING, HOVER_TRANSITION } from './styles'

interface SectionErrorProps {
  onRetry: () => void
}

const SectionError = ({ onRetry }: SectionErrorProps) => {
  const { t } = useTranslation()

  return (
    <section
      role="alert"
      className={`flex items-center justify-between gap-3 px-4 py-4 ${CARD}`}
    >
      <p className="text-sm text-ink-secondary">{t('webHome.loadFailed')}</p>
      <button
        type="button"
        onClick={onRetry}
        className={`h-9 shrink-0 rounded-xl bg-action px-4 text-sm font-bold text-action-foreground hover:bg-action-hover ${HOVER_TRANSITION} ${FOCUS_RING}`}
      >
        {t('common.tryAgain')}
      </button>
    </section>
  )
}

export default SectionError
