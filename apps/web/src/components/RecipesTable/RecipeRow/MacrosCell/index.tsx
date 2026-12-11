import EmptyDash from '../../EmptyDash'
import { formatMacroValue, getMacroShares } from '../../helpers'

interface MacrosCellProps {
  protein: number | null
  fat: number | null
  carbs: number | null
}

const LETTER_CLASS = 'text-ink-secondary'

// Stacked bar of each macro's share of the serving's energy, with P / F / C grams underneath.
const MacrosCell = ({ protein, fat, carbs }: MacrosCellProps) => {
  const shares = getMacroShares(protein, fat, carbs)
  if (!shares) return <EmptyDash />

  return (
    <div className="flex w-[150px] flex-col gap-[5px]">
      <div
        className="flex h-1.5 gap-0.5 overflow-hidden rounded-[3px]"
        aria-hidden="true"
      >
        <span
          className="block h-full bg-protein"
          style={{ width: `${shares.protein}%` }}
        />
        <span
          className="block h-full bg-fat"
          style={{ width: `${shares.fat}%` }}
        />
        <span
          className="block h-full bg-carbs"
          style={{ width: `${shares.carbs}%` }}
        />
      </div>
      <div className="flex gap-2.5 whitespace-nowrap text-xs tabular-nums">
        <span className={LETTER_CLASS}>
          <b className="font-bold text-protein-ink">
            {formatMacroValue(protein)}
          </b>
          P
        </span>
        <span className={LETTER_CLASS}>
          <b className="font-bold text-fat-ink">{formatMacroValue(fat)}</b>F
        </span>
        <span className={LETTER_CLASS}>
          <b className="font-bold text-carbs-ink">{formatMacroValue(carbs)}</b>C
        </span>
      </div>
    </div>
  )
}

export default MacrosCell
