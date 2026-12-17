import { useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { SHOPPING_ITEM_MAX_LENGTH } from '@carrot/shared/hooks/useShoppingList'
import type { ShoppingCategory } from '@carrot/shared/types'
import { useKeyboardInset } from '../../../hooks/useKeyboardInset'
import { useMediaQuery } from '../../../hooks/useMediaQuery'
import { guessCategory, parseItemText } from '../aisles'
import CategoryChip from './CategoryChip'

interface AddItemRowProps {
  categories: ShoppingCategory[]
  onAdd: (text: string, category: ShoppingCategory) => void
}

const AddItemRow = ({ categories, onAdd }: AddItemRowProps) => {
  const { t, i18n } = useTranslation()
  const [text, setText] = useState('')
  const wide = useMediaQuery('(min-width: 768px)')
  const isTouch = useMediaQuery('(pointer: coarse)')
  const keyboardInset = useKeyboardInset()
  const inputRef = useRef<HTMLInputElement>(null)
  const submittedRef = useRef(false)
  const [picked, setPicked] = useState<ShoppingCategory | null>(null)
  const trimmed = text.trim()
  const parsed = trimmed ? parseItemText(trimmed) : null
  const category = trimmed
    ? (picked ?? guessCategory(trimmed, i18n.resolvedLanguage ?? i18n.language))
    : null

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!trimmed || !category || submittedRef.current) return

    submittedRef.current = true
    onAdd(trimmed, category)
    setText('')
    setPicked(null)
    // Close the on-screen keyboard on touch devices; with a mouse focus stays for the next item.
    if (isTouch) inputRef.current?.blur()
  }

  // The submit button is disabled while empty, so the browser won't submit; Enter then just closes the keyboard.
  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' && !trimmed && isTouch) inputRef.current?.blur()
  }

  const renderChips = () =>
    parsed && category ? (
      <>
        {parsed.amount && (
          <span className="whitespace-nowrap rounded-full bg-control px-2.25 py-1 text-xs font-extrabold">
            {parsed.amount}
          </span>
        )}
        <CategoryChip
          category={category}
          categories={categories}
          onPick={setPicked}
        />
      </>
    ) : null

  return (
    <form
      onSubmit={handleSubmit}
      style={keyboardInset > 0 ? { bottom: keyboardInset } : undefined}
      className="fixed inset-x-0 bottom-[calc(var(--bottom-nav-height)+env(safe-area-inset-bottom))] z-sticky flex flex-col gap-2 border-t border-line bg-surface-raised md:border-input-border px-3.5 pb-3 pt-3 md:static md:z-auto md:flex-row md:items-center md:gap-2.5 md:rounded-control md:border md:border-t md:border-[1.5px] md:py-0 md:pl-4 md:pr-1.5 md:h-13"
    >
      <div className="flex min-h-0 gap-1.5 md:hidden">{renderChips()}</div>
      <div className="flex items-center gap-2 md:contents">
        <div className="flex h-13 flex-1 items-center rounded-full bg-control px-4.5 ring-1 ring-inset ring-input-border md:h-auto md:bg-transparent md:p-0 md:ring-0">
          <input
            ref={inputRef}
            maxLength={SHOPPING_ITEM_MAX_LENGTH}
            type="text"
            data-shopping-add=""
            value={text}
            onChange={(event) => {
              submittedRef.current = false
              setText(event.target.value)
              if (!event.target.value.trim()) setPicked(null)
            }}
            onKeyDown={handleKeyDown}
            placeholder={
              wide
                ? t('shoppingList.addItemHint')
                : t('shoppingList.addItemShort')
            }
            aria-label={t('shoppingList.addItemShort')}
            className="min-w-0 flex-1 bg-transparent text-input md:text-sm text-ink outline-none placeholder:text-ink-tertiary"
          />
        </div>
        <div className="hidden items-center gap-2.5 md:flex">
          {renderChips()}
        </div>
        <button
          type="submit"
          disabled={!trimmed}
          aria-label={t('common.add')}
          className={`flex h-13 w-13 shrink-0 items-center justify-center rounded-full font-extrabold transition-all duration-150 md:h-10 md:w-auto md:gap-1.5 md:rounded-field md:pl-3 md:pr-4 md:text-sm ${
            trimmed
              ? 'bg-action text-action-foreground'
              : 'bg-control text-ink-tertiary'
          }`}
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            aria-hidden="true"
            className="md:h-3.5 md:w-3.5"
          >
            <path d="M12 5v14M5 12h14" />
          </svg>
          <span className="hidden md:inline">{t('common.add')}</span>
        </button>
      </div>
    </form>
  )
}

export default AddItemRow
