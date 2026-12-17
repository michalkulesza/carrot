import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { SHOPPING_ITEM_MAX_LENGTH } from '@carrot/shared/hooks/useShoppingList'
import type { ShoppingCategory } from '@carrot/shared/types'
import { AISLE_STYLES, guessCategory } from '../aisles'

interface AddBarProps {
  onAdd: (text: string, category: ShoppingCategory) => void
}

/** The big "Add an item" field; shows the aisle it will land in while typing. */
const AddBar = ({ onAdd }: AddBarProps) => {
  const { t, i18n } = useTranslation()
  const [text, setText] = useState('')
  const trimmed = text.trim()
  const category = trimmed
    ? guessCategory(trimmed, i18n.resolvedLanguage ?? i18n.language)
    : null

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!trimmed || !category) return

    // Clearing the field right away means a second Enter / click has nothing left to submit.
    onAdd(trimmed, category)
    setText('')
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex h-12.5 items-center gap-2.5 rounded-2xl bg-surface-raised pl-4 pr-1.5 ring-1 ring-inset ring-input-border transition-shadow focus-within:ring-2 focus-within:ring-action motion-reduce:transition-none"
    >
      <svg
        aria-hidden="true"
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
        className="shrink-0 text-action"
      >
        <path d="M12 5v14M5 12h14" />
      </svg>
      <input
        type="text"
        data-shopping-add=""
        maxLength={SHOPPING_ITEM_MAX_LENGTH}
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder={t('shoppingList.addBarHint')}
        aria-label={t('shoppingList.addItemShort')}
        className="min-w-0 flex-1 bg-transparent text-input md:text-body text-ink outline-none placeholder:text-ink-tertiary"
      />
      {category && (
        <span
          className="whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-extrabold"
          style={{
            background: AISLE_STYLES[category].bg,
            color: AISLE_STYLES[category].fg,
          }}
        >
          <span aria-hidden="true">✦ </span>
          {t(`shoppingList.categories.${category}`)}
        </span>
      )}
      <button
        type="submit"
        disabled={!trimmed}
        className="h-10 cursor-pointer rounded-xl bg-action px-5 text-sm font-extrabold text-action-foreground transition-colors hover:bg-action-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action disabled:cursor-default disabled:bg-control disabled:text-ink-tertiary disabled:hover:bg-control motion-reduce:transition-none"
      >
        {t('common.add')}
      </button>
    </form>
  )
}

export default AddBar
