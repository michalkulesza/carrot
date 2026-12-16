import { useTranslation } from 'react-i18next'
import { FOCUS_RING } from '../../utils/focusRing'

interface PopupStepperProps {
  servings: number
  onDecrease: () => void
  onIncrease: () => void
  desktop: boolean
}

const PopupStepper = ({
  servings,
  onDecrease,
  onIncrease,
  desktop,
}: PopupStepperProps) => {
  const { t } = useTranslation()
  const size = desktop
    ? 'h-[30px] w-[30px] rounded-lg text-lg hover:bg-action-tint'
    : 'h-11 w-11 rounded-[10px] text-[22px] active:bg-action-tint'
  const button = `flex items-center justify-center font-extrabold text-action-ink cursor-pointer aria-disabled:cursor-default aria-disabled:opacity-40 ${FOCUS_RING} ${size}`

  return (
    <div className="flex items-center">
      <button
        type="button"
        onClick={servings <= 1 ? undefined : onDecrease}
        aria-disabled={servings <= 1 || undefined}
        aria-label={t('recipes.decreaseServings')}
        className={button}
      >
        −
      </button>
      <span
        role="status"
        aria-live="polite"
        aria-label={t('recipes.servings', { count: servings })}
        className={`w-7 text-center font-extrabold ${desktop ? 'text-base' : 'text-[17px]'}`}
      >
        {servings}
      </span>
      <button
        type="button"
        onClick={servings >= 99 ? undefined : onIncrease}
        aria-disabled={servings >= 99 || undefined}
        aria-label={t('recipes.increaseServings')}
        className={button}
      >
        +
      </button>
    </div>
  )
}

export default PopupStepper
