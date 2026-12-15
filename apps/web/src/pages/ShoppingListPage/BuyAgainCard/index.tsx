import { useTranslation } from 'react-i18next'
import type { BuyAgainSuggestion } from '@carrot/shared/types'

interface BuyAgainCardProps {
  suggestions: BuyAgainSuggestion[]
  onAdd: (suggestion: BuyAgainSuggestion) => void
}

const BuyAgainCard = ({ suggestions, onAdd }: BuyAgainCardProps) => {
  const { t } = useTranslation()

  return (
    <section className="flex flex-col gap-2.5 rounded-[20px] border border-line bg-surface-raised p-4 shadow-[0_1px_0_rgba(28,28,30,0.08),0_20px_40px_-32px_rgba(40,20,5,0.4)]">
      <h2 className="text-base font-bold">
        {t('shoppingList.buyAgain.title')}
      </h2>
      <p className="-mt-1.5 text-[12.5px] text-ink-secondary">
        {t('shoppingList.buyAgain.hintWeb')}
      </p>
      <ul className="flex flex-wrap gap-1.5">
        {suggestions.map((suggestion) => (
          <li key={suggestion.name} className="max-w-full min-w-0">
            <button
              type="button"
              onClick={() => onAdd(suggestion)}
              title={suggestion.name}
              aria-label={t('shoppingList.buyAgain.addChip', {
                name: suggestion.name,
              })}
              className="inline-flex h-[30px] max-w-full min-w-0 cursor-pointer items-center gap-1.5 rounded-full bg-control px-[11px] text-[13px] font-semibold text-ink transition-colors hover:bg-control-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
            >
              <span
                aria-hidden="true"
                className="shrink-0 font-extrabold text-action-ink"
              >
                +
              </span>
              <span className="truncate">{suggestion.name}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

export default BuyAgainCard
