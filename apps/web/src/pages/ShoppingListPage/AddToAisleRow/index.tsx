import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { SHOPPING_ITEM_MAX_LENGTH } from '@carrot/shared/hooks/useShoppingList'
import { FIELD_FOCUS_RING, FOCUS_RING } from '../../../utils/focusRing'

interface AddToAisleRowProps {
  aisleName: string
  onAdd: (text: string) => void
}

/** The last row of an aisle card: "+ Add item" turns into an input that adds to that aisle. */
const AddToAisleRow = ({ aisleName, onAdd }: AddToAisleRowProps) => {
  const { t } = useTranslation()
  const [isOpen, setIsOpen] = useState(false)
  const [text, setText] = useState('')

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const trimmed = text.trim()
    if (!trimmed) return

    onAdd(trimmed)
    setText('')
  }

  const handleBlur = () => {
    if (!text.trim()) setIsOpen(false)
  }

  if (!isOpen) {
    return (
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className={`flex w-full cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2 text-left text-sm font-bold text-action-ink transition-colors hover:bg-surface-card motion-reduce:transition-none ${FOCUS_RING}`}
      >
        <span
          aria-hidden="true"
          className="flex h-5.5 w-5.5 shrink-0 items-center justify-center text-subtitle leading-none"
        >
          +
        </span>
        {t('shoppingList.addItem')}
      </button>
    )
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex items-center gap-3 rounded-xl px-2.5 py-2"
    >
      <span
        aria-hidden="true"
        className="flex h-5.5 w-5.5 shrink-0 items-center justify-center text-subtitle font-bold leading-none text-action-ink"
      >
        +
      </span>
      <input
        type="text"
        autoFocus
        maxLength={SHOPPING_ITEM_MAX_LENGTH}
        value={text}
        aria-label={t('shoppingList.addToAisle', { aisle: aisleName })}
        placeholder={t('shoppingList.addToAisle', { aisle: aisleName })}
        onChange={(event) => setText(event.target.value)}
        onBlur={handleBlur}
        onKeyDown={(event) => {
          if (event.key === 'Escape') setIsOpen(false)
        }}
        className={`min-w-0 flex-1 border-b border-action bg-transparent text-input md:text-body text-ink placeholder:text-ink-tertiary ${FIELD_FOCUS_RING}`}
      />
    </form>
  )
}

export default AddToAisleRow
