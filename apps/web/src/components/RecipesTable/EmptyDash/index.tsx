import { useTranslation } from 'react-i18next'

const EmptyDash = () => {
  const { t } = useTranslation()

  return (
    <span className="text-ink-placeholder">
      <span aria-hidden="true">—</span>
      <span className="sr-only">{t('a11y.library.notAvailable')}</span>
    </span>
  )
}

export default EmptyDash
