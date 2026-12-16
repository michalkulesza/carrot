import { useTranslation } from 'react-i18next'

const LoadingState = () => {
  const { t } = useTranslation()

  return (
    <div
      role="status"
      className="flex items-center justify-center py-24 text-ink-tertiary"
    >
      <p className="text-sm">{t('common.loading')}</p>
    </div>
  )
}

export default LoadingState
