import { Plus } from 'react-feather'
import { useTranslation } from 'react-i18next'

interface QuickMealRowProps {
  text: string
  disabled: boolean
  onAdd: () => void
}

const QuickMealRow = ({ text, disabled, onAdd }: QuickMealRowProps) => {
  const { t } = useTranslation()

  return (
    <button
      type="button"
      onClick={() => {
        if (!disabled) onAdd()
      }}
      aria-disabled={disabled || undefined}
      className={`flex w-full items-center gap-3 rounded-[14px] bg-row-hover p-2 text-left transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-action ${disabled ? 'opacity-60' : 'hover:bg-action-tint'}`}
    >
      <span className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-xl bg-action text-action-foreground">
        <Plus size={20} aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-bold text-ink">
          {t('mealPlan.addQuickMeal', { text })}
        </span>
        <span className="block text-xs text-ink-secondary">
          {t('mealPlan.quickMealHint')}
        </span>
      </span>
    </button>
  )
}

export default QuickMealRow
