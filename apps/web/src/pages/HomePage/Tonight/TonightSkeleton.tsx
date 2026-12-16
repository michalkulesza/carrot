import { useTranslation } from 'react-i18next'

const BLOCK = 'animate-pulse bg-control motion-reduce:animate-none'

const TonightSkeleton = () => {
  const { t } = useTranslation()

  return (
    <div
      role="status"
      aria-label={t('common.loading')}
      className="flex gap-5 rounded-3xl border border-line bg-surface-raised p-4.5"
    >
      <div
        className={`size-22 shrink-0 rounded-popup lg:size-30 lg:rounded-hero ${BLOCK}`}
      />
      <div className="flex flex-1 flex-col gap-3">
        <div className={`h-3 w-32 rounded-full ${BLOCK}`} />
        <div className={`h-7 w-2/3 rounded-lg ${BLOCK}`} />
        <div className={`h-4 w-40 rounded-full ${BLOCK}`} />
        <div className="mt-auto flex gap-2.5">
          <div className={`h-11.5 w-36 rounded-control ${BLOCK}`} />
          <div className={`h-11.5 w-32 rounded-control ${BLOCK}`} />
        </div>
      </div>
    </div>
  )
}

export default TonightSkeleton
