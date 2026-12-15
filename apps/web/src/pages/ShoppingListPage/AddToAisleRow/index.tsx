import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'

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
        className="flex w-full cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2 text-left text-[14px] font-bold text-action-ink transition-colors hover:bg-surface-card focus-visible:outline-2 focus-visible:outline-action motion-reduce:transition-none"
      >
        <span
          aria-hidden="true"
          className="flex h-[22px] w-[22px] shrink-0 items-center justify-center text-lg leading-none"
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
        className="flex h-[22px] w-[22px] shrink-0 items-center justify-center text-lg font-bold leading-none text-action-ink"
      >
        +
      </span>
      <input
        type="text"
        autoFocus
        value={text}
        aria-label={t('shoppingList.addToAisle', { aisle: aisleName })}
        placeholder={t('shoppingList.addToAisle', { aisle: aisleName })}
        onChange={(event) => setText(event.target.value)}
        onBlur={handleBlur}
        onKeyDown={(event) => {
          if (event.key === 'Escape') setIsOpen(false)
        }}
        className="min-w-0 flex-1 border-b border-action bg-transparent text-[15px] text-ink placeholder:text-ink-placeholder focus:outline-none"
      />
    </form>
  )
}

export default AddToAisleRow
