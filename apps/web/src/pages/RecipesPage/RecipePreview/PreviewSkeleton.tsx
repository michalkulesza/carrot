import { useTranslation } from 'react-i18next'

const Bar = ({ className }: { className: string }) => (
  <div
    className={`animate-pulse rounded-lg bg-control motion-reduce:animate-none ${className}`}
  />
)

const PreviewSkeleton = () => {
  const { t } = useTranslation()

  return (
    <div role="status" aria-busy="true" className="flex flex-col gap-4">
      <span className="sr-only">{t('common.loading')}</span>
      <div aria-hidden="true" className="contents">
        <Bar className="h-67.5 rounded-3xl" />
        <div className="flex flex-col gap-2">
          <Bar className="h-8 w-3/4" />
          <Bar className="h-4 w-1/2" />
        </div>
        <div className="flex gap-2">
          <Bar className="h-11 flex-1 rounded-control" />
          <Bar className="h-11 flex-1 rounded-control" />
          <Bar className="h-11 flex-1 rounded-control" />
        </div>
        <div className="grid grid-cols-4 gap-2.5">
          <Bar className="h-17 rounded-2xl" />
          <Bar className="h-17 rounded-2xl" />
          <Bar className="h-17 rounded-2xl" />
          <Bar className="h-17 rounded-2xl" />
        </div>
        <Bar className="h-48 rounded-popup" />
      </div>
    </div>
  )
}

export default PreviewSkeleton
