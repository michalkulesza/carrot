import { useTranslation } from 'react-i18next'
import ContextMenuIcon from '../../components/ContextMenu/ContextMenuIcon'
import { FOCUS_RING } from '../../utils/focusRing'
import { weekLabelKey } from './weekLabel'
import { formatWeekRange } from './weekUtils'

interface WeekStepperProps {
  start: string
  offset: number
  locale: string
  onPrev: () => void
  onNext: () => void
  onToday: () => void
}

const STEP_BUTTON = `flex h-9 w-[34px] cursor-pointer items-center justify-center rounded-[9px] text-ink-secondary transition-colors hover:bg-control-hover hover:text-ink motion-reduce:transition-none ${FOCUS_RING}`

/** ‹ 7 – 13 Dec › on a control track; the centre pill jumps back to this week. */
const WeekStepper = ({
  start,
  offset,
  locale,
  onPrev,
  onNext,
  onToday,
}: WeekStepperProps) => {
  const { t } = useTranslation()
  const labelKey = weekLabelKey(offset)
  const range = formatWeekRange(start, locale)
  // Everything printed on the button ("14 – 20 Dec" and "This week") leads the spoken name.
  const visibleLabel = labelKey ? `${range} ${t(labelKey)}` : range

  return (
    <div className="flex items-center rounded-xl bg-control p-[3px]">
      <button
        type="button"
        onClick={onPrev}
        aria-label={t('mealPlan.prevWeek')}
        className={STEP_BUTTON}
      >
        <ContextMenuIcon path="m15 18-6-6 6-6" size={18} strokeWidth={2.4} />
      </button>
      <button
        type="button"
        onClick={onToday}
        aria-label={t('a11y.planning.weekButton', {
          range: visibleLabel,
        })}
        className={`flex h-9 min-w-[116px] cursor-pointer flex-col items-center justify-center rounded-[9px] bg-surface-raised shadow-sm transition-colors hover:bg-surface-card motion-reduce:transition-none ${FOCUS_RING}`}
      >
        <span className="text-[13.5px] font-bold leading-tight text-ink">
          {range}
        </span>{' '}
        <span className="min-h-[13px] text-[11px] leading-tight text-ink-tertiary">
          {labelKey ? t(labelKey) : ''}
        </span>
      </button>
      <button
        type="button"
        onClick={onNext}
        aria-label={t('mealPlan.nextWeek')}
        className={STEP_BUTTON}
      >
        <ContextMenuIcon path="m9 18 6-6-6-6" size={18} strokeWidth={2.4} />
      </button>
    </div>
  )
}

export default WeekStepper
