import { Minus, Plus } from 'react-feather'
import { useTranslation } from 'react-i18next'
import { FOCUS_RING } from '../../utils/focusRing'

interface ServingStepperProps {
  servings: number
  onDecrease: () => void
  onIncrease: () => void
}

const ServingStepper = ({
  servings,
  onDecrease,
  onIncrease,
}: ServingStepperProps) => {
  const { t } = useTranslation()
  const canDecrease = servings > 1
  const canIncrease = servings < 99
  const servingCountLabel = t('recipes.servings', { count: servings })

  return (
    <div className="flex min-h-11 items-center justify-between">
      <span className="text-sm text-ink-body">{t('recipes.serves')}</span>
      <div className="flex items-center overflow-hidden rounded-[10px] bg-control">
        <button
          type="button"
          onClick={canDecrease ? onDecrease : undefined}
          aria-disabled={!canDecrease || undefined}
          aria-label={t('recipes.decreaseServings')}
          className={`flex h-11 w-11 cursor-pointer items-center justify-center text-action-ink transition-colors hover:bg-control-hover aria-disabled:cursor-default aria-disabled:text-ink-placeholder aria-disabled:hover:bg-transparent ${FOCUS_RING}`}
        >
          <Minus size={20} aria-hidden="true" />
        </button>
        <span
          role="status"
          aria-live="polite"
          aria-label={servingCountLabel}
          className="min-w-11 text-center text-base font-semibold text-ink"
        >
          {servings}
        </span>
        <button
          type="button"
          onClick={canIncrease ? onIncrease : undefined}
          aria-disabled={!canIncrease || undefined}
          aria-label={t('recipes.increaseServings')}
          className={`flex h-11 w-11 cursor-pointer items-center justify-center text-action-ink transition-colors hover:bg-control-hover aria-disabled:cursor-default aria-disabled:text-ink-placeholder aria-disabled:hover:bg-transparent ${FOCUS_RING}`}
        >
          <Plus size={20} aria-hidden="true" />
        </button>
      </div>
    </div>
  )
}

export default ServingStepper
