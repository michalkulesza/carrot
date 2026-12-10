import { useTranslation } from 'react-i18next'
import CheckBox from './CheckBox'
import type { IngredientRow as IngredientRowData } from './helpers'

interface IngredientRowProps {
  row: IngredientRowData
  checked: boolean
  onToggle: (key: string) => void
}

const IngredientRow = ({ row, checked, onToggle }: IngredientRowProps) => {
  const { t } = useTranslation()
  const handleClick = () => onToggle(row.key)

  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      onClick={handleClick}
      className={`flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-1 py-[7px] text-left transition-colors hover:bg-control focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-action motion-reduce:transition-none ${
        checked ? '' : 'opacity-75'
      }`}
    >
      <CheckBox checked={checked} />
      <span className="w-[70px] shrink-0 text-sm font-bold text-ink">
        {row.amount}
      </span>
      <span className="min-w-0 flex-1 text-sm text-ink">{row.name}</span>
      {row.inList !== null && (
        <span className="whitespace-nowrap rounded-full bg-success-tint px-[7px] py-0.5 text-[11.5px] font-[650] text-success-ink">
          {row.inList
            ? t('addToList.inListAmount', { amount: row.inList })
            : t('addToList.inList')}
        </span>
      )}
    </button>
  )
}

export default IngredientRow
