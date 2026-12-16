import { Minus, Plus } from 'react-feather'
import { useTranslation } from 'react-i18next'
import { MAX_SERVINGS, MIN_SERVINGS } from '@carrot/shared/utils/servings'

interface ServesStepperProps {
  servings: number
  onChange: (servings: number) => void
}

const STEP =
  'flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg font-bold text-ink transition-colors hover:bg-control-hover focus-visible:outline-2 focus-visible:outline-action aria-disabled:cursor-default aria-disabled:text-ink-placeholder aria-disabled:hover:bg-transparent motion-reduce:transition-none'

const ServesStepper = ({ servings, onChange }: ServesStepperProps) => {
  const { t } = useTranslation()
  const handleDecrease = () => onChange(Math.max(MIN_SERVINGS, servings - 1))
  const handleIncrease = () => onChange(Math.min(MAX_SERVINGS, servings + 1))

  return (
    <div className="flex flex-col items-end gap-0.5">
      <span className="text-[11px] font-bold uppercase text-ink-tertiary">
        {t('recipes.serves')}
      </span>
      <div className="flex items-center gap-0.5 rounded-[11px] bg-control p-[3px]">
        <button
          type="button"
          onClick={handleDecrease}
          aria-disabled={servings <= MIN_SERVINGS || undefined}
          aria-label={t('recipes.decreaseServings')}
          className={STEP}
        >
          <Minus size={14} aria-hidden="true" />
        </button>
        <span
          role="status"
          aria-live="polite"
          aria-label={t('recipes.servings', { count: servings })}
          className="min-w-[22px] text-center text-sm font-bold text-ink"
        >
          {servings}
        </span>
        <button
          type="button"
          onClick={handleIncrease}
          aria-disabled={servings >= MAX_SERVINGS || undefined}
          aria-label={t('recipes.increaseServings')}
          className={STEP}
        >
          <Plus size={14} aria-hidden="true" />
        </button>
      </div>
    </div>
  )
}

export default ServesStepper
