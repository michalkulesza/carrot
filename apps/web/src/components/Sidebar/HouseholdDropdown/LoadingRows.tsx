import { useTranslation } from 'react-i18next'

const SKELETON_ROWS = [0, 1]

const LoadingRows = () => {
  const { t } = useTranslation()

  return (
    <div
      role="status"
      aria-label={t('common.loading')}
      className="flex flex-col"
    >
      {SKELETON_ROWS.map((key) => (
        <div key={key} className="flex items-center gap-2.5 px-2 py-1.5">
          <span className="h-7 w-7 shrink-0 animate-pulse rounded-[10px] bg-control" />
          <span className="flex flex-1 flex-col gap-1">
            <span className="h-3 w-24 animate-pulse rounded bg-control" />
            <span className="h-2.5 w-32 animate-pulse rounded bg-control" />
          </span>
        </div>
      ))}
    </div>
  )
}

export default LoadingRows
