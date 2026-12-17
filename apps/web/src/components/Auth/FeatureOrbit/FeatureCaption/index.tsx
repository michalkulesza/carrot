import { useTranslation } from 'react-i18next'
import { FOCUS_RING } from '../../../../utils/focusRing'
import { FEATURES } from '../features'

interface FeatureCaptionProps {
  activeIndex: number
  onSelect: (index: number) => void
  isPaused: boolean
  onTogglePause: () => void
}

const FeatureCaption = ({
  activeIndex,
  onSelect,
  isPaused,
  onTogglePause,
}: FeatureCaptionProps) => {
  const { t } = useTranslation()
  const active = FEATURES[activeIndex] ?? FEATURES[0]!
  const total = String(FEATURES.length).padStart(2, '0')
  const position = String(activeIndex + 1).padStart(2, '0')

  return (
    <div className="absolute bottom-9 left-9 z-nav flex w-50 flex-col items-start gap-3 text-left">
      <div className="flex flex-col items-start gap-1.5">
        <span className="text-xs font-extrabold tracking-caps text-action-ink">
          {position} / {total}
        </span>
        <span className="text-title leading-[1.15] font-extrabold text-ink">
          {t(`${active.translationPrefix}.title`)}
        </span>
        <span className="min-h-11 text-body leading-[1.45] font-semibold text-pretty text-ink-secondary">
          {t(`${active.translationPrefix}.description`)}
        </span>
      </div>
      <div className="flex items-center">
        <button
          type="button"
          onClick={onTogglePause}
          aria-pressed={isPaused}
          aria-label={t('a11y.account.pauseFeatureAnimation')}
          className={`mr-1 flex size-6 cursor-pointer items-center justify-center rounded-full text-ink-secondary transition-colors hover:bg-control hover:text-ink motion-reduce:transition-none ${FOCUS_RING}`}
        >
          <svg
            aria-hidden="true"
            width="12"
            height="12"
            viewBox="0 0 24 24"
            fill="currentColor"
          >
            {isPaused ? (
              <path d="M7 4.5v15l12-7.5z" />
            ) : (
              <path d="M6 4h4v16H6zM14 4h4v16h-4z" />
            )}
          </svg>
        </button>
        {/* Each dot sits in its own 24px square (the target), so neighbours never overlap. */}
        {FEATURES.map(({ key }, index) => {
          const isActive = index === activeIndex

          return (
            <button
              key={key}
              type="button"
              onClick={() => onSelect(index)}
              aria-label={t('auth.features.dotLabel', { index: index + 1 })}
              aria-current={isActive ? 'true' : undefined}
              className={`group flex size-6 cursor-pointer items-center justify-center rounded-full ${FOCUS_RING}`}
            >
              <span
                aria-hidden="true"
                className={`block h-2 rounded-full transition-all duration-300 motion-reduce:transition-none ${
                  isActive
                    ? 'w-6 bg-action group-hover:bg-action-hover'
                    : 'w-2 bg-line-strong group-hover:bg-ink-tertiary'
                }`}
              />
            </button>
          )
        })}
      </div>
    </div>
  )
}

export default FeatureCaption
