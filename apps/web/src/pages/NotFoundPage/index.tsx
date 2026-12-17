import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { usePageTitle } from '../../hooks/usePageTitle'
import { FOCUS_RING } from '../../utils/focusRing'

const NotFoundPage = () => {
  const { t } = useTranslation()
  usePageTitle(t('notFound.title'))

  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 p-8 text-center">
      <h1 className="text-title font-extrabold text-ink">
        {t('notFound.title')}
      </h1>
      <p className="text-sm text-ink-secondary">{t('notFound.body')}</p>
      <Link
        to="/"
        className={`mt-2 cursor-pointer rounded-xl bg-action px-5 py-2.5 text-sm font-extrabold text-action-foreground transition-colors hover:bg-action-hover motion-reduce:transition-none ${FOCUS_RING}`}
      >
        {t('notFound.home')}
      </Link>
    </div>
  )
}

export default NotFoundPage
