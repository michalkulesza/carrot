import { useTranslation } from 'react-i18next'

const BLOCK = 'animate-pulse rounded-card bg-control motion-reduce:animate-none'

/** Placeholder for the add bar, progress card and two aisle columns while the list loads. */
const DesktopSkeleton = () => {
  const { t } = useTranslation()

  return (
    <div className="flex flex-col gap-4" aria-busy="true">
      <span className="sr-only">{t('common.loading')}</span>
      <div className={`h-12.5 ${BLOCK}`} />
      <div className={`h-19.5 ${BLOCK}`} />
      <div className="columns-2 gap-4">
        <div className={`mb-4 h-60 ${BLOCK}`} />
        <div className={`mb-4 h-40 ${BLOCK}`} />
        <div className={`mb-4 h-50 ${BLOCK}`} />
      </div>
    </div>
  )
}

export default DesktopSkeleton
