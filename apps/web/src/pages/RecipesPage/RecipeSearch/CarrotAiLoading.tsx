import { useTranslation } from 'react-i18next'

interface CarrotAiLoadingProps {
  recipeCount: number
}

const SKELETON_ROWS = [
  { title: 'w-[62%]', meta: 'w-[40%]' },
  { title: 'w-[48%]', meta: 'w-[34%]' },
  { title: 'w-[56%]', meta: 'w-[44%]' },
]
const DOT_DELAYS = ['0s', '0.15s', '0.3s']
const SHIMMER =
  'bg-search-skeleton bg-[linear-gradient(90deg,var(--color-search-skeleton)_0%,var(--color-search-skeleton-shine)_50%,var(--color-search-skeleton)_100%)] bg-size-[400px_100%] motion-safe:animate-search-shimmer'

const CarrotAiLoading = ({ recipeCount }: CarrotAiLoadingProps) => {
  const { t } = useTranslation()

  return (
    <div role="status">
      <div className="flex items-center gap-2 px-2.5 pt-0.5 pb-1 text-[13px] text-ink-tertiary">
        <span className="flex gap-[3px]" aria-hidden="true">
          {DOT_DELAYS.map((delay) => (
            <span
              key={delay}
              className="w-[5px] h-[5px] rounded-full bg-action motion-safe:animate-search-dot"
              style={{ animationDelay: delay }}
            />
          ))}
        </span>
        {t('search.lookingThrough', { count: recipeCount })}
      </div>
      {SKELETON_ROWS.map((row) => (
        <div
          key={row.title}
          className="flex items-center gap-3 px-2.5 py-2"
          aria-hidden="true"
        >
          <span className={`w-10 h-10 rounded-[10px] shrink-0 ${SHIMMER}`} />
          <span className="flex flex-col gap-[7px] flex-1">
            <span className={`h-3 rounded-md ${row.title} ${SHIMMER}`} />
            <span className={`h-2.5 rounded-md ${row.meta} ${SHIMMER}`} />
          </span>
        </div>
      ))}
    </div>
  )
}

export default CarrotAiLoading
