import { useTranslation } from 'react-i18next'
import { proxyUrl } from '../../utils/imageUtils'
import NetworkImage from '../NetworkImage'

interface RecipeRailBarProps {
  title: string
  thumbnailUrl: string | null
  visible: boolean
  onBackToTop: () => void
  className?: string
}

// Zero-height sticky wrapper so the bar overlays the rail without taking
// space; callers cancel any rail padding/gap via className.
const RecipeRailBar = ({
  title,
  thumbnailUrl,
  visible,
  onBackToTop,
  className = '',
}: RecipeRailBarProps) => {
  const { t } = useTranslation()
  const thumbnail = proxyUrl(thumbnailUrl)

  return (
    <div className={`sticky top-0 z-raised h-0 shrink-0 ${className}`}>
      <button
        type="button"
        onClick={onBackToTop}
        aria-label={t('recipes.backToTop')}
        inert={!visible || undefined}
        className={`absolute inset-x-0 top-0 flex items-center gap-2.5 border-b border-line bg-surface-raised/95 py-2.5 pl-3.5 pr-3 text-left shadow-rail transition-[opacity,transform] duration-200 motion-reduce:transition-none ${
          visible
            ? 'translate-y-0 opacity-100'
            : 'pointer-events-none -translate-y-2 opacity-0'
        }`}
      >
        <span className="h-9 w-9 shrink-0 overflow-hidden rounded-badge bg-control">
          {thumbnail && (
            <NetworkImage
              src={thumbnail}
              size="thumb"
              alt=""
              className="h-full w-full object-cover"
            />
          )}
        </span>
        <span className="min-w-0 flex-1 truncate text-body font-extrabold">
          {title || t('recipes.recipeNamePlaceholder')}
        </span>
        <span className="flex h-7.5 w-7.5 shrink-0 items-center justify-center rounded-lg bg-control text-ink-secondary">
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.6"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="m6 15 6-6 6 6" />
          </svg>
        </span>
      </button>
    </div>
  )
}

export default RecipeRailBar
