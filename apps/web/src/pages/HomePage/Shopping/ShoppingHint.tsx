import { useCallback, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { MealPlanEntry } from '@carrot/shared/types'
import AddToListPopover from '../../../components/AddToListPopover'
import { ADD_TO_LIST_TRIGGER_ATTRIBUTE } from '../../../components/AddToListPopover/usePopoverBehavior'
import { toAnchor } from '../../../components/ContextMenu/helpers'
import type { ContextMenuAnchor } from '../../../components/ContextMenu/types'
import { entryTitle } from '../../MealPlanPage/dishEntry'
import { formatWeekdayShort } from '../../MealPlanPage/weekUtils'
import { FOCUS_RING, HOVER_TRANSITION } from '../styles'

interface ShoppingHintProps {
  /** The first upcoming recipe dish whose ingredients are not on the list yet. */
  entry: MealPlanEntry
  locale: string
}

const TRIGGER = { [ADD_TO_LIST_TRIGGER_ATTRIBUTE]: '' }

/** "<Dish> (<Sat>) isn't on the list yet · Add items": the button opens the add-to-list popover. */
const ShoppingHint = ({ entry, locale }: ShoppingHintProps) => {
  const { t } = useTranslation()
  const buttonRef = useRef<HTMLButtonElement>(null)
  const [anchor, setAnchor] = useState<ContextMenuAnchor | null>(null)
  const day = formatWeekdayShort(entry.date, locale)
  const text = t('webHome.shopping.hint', { dish: entryTitle(entry), day })

  const toggle = () => {
    if (!buttonRef.current) return

    const next = toAnchor(buttonRef.current.getBoundingClientRect())
    setAnchor((current) => (current ? null : next))
  }
  const close = useCallback(() => setAnchor(null), [])

  return (
    <p className="text-caption-lg leading-snug text-ink-secondary">
      <span title={text}>{text}</span>
      {' · '}
      <button
        ref={buttonRef}
        type="button"
        {...TRIGGER}
        aria-haspopup="dialog"
        aria-expanded={anchor !== null}
        onClick={toggle}
        className={`rounded-md font-bold text-action-ink hover:underline hover:underline-offset-2 ${HOVER_TRANSITION} ${FOCUS_RING}`}
      >
        {t('webHome.shopping.addItems')}
      </button>
      {anchor && entry.recipe && (
        <AddToListPopover
          recipeId={entry.recipe.id}
          initialRecipe={entry.recipe}
          contextLabel={day}
          anchor={anchor}
          onClose={close}
        />
      )}
    </p>
  )
}

export default ShoppingHint
