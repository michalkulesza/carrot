import { useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import type { PresenceUser, ShoppingListItem } from '@carrot/shared/types'
import RowMenu from '../../../components/RecipesTable/RowMenu'
import { useRowMenu } from '../../../components/RecipesTable/useRowMenu'
import type { ContextMenuEntry } from '../../../components/ContextMenu/types'
import { AISLE_STYLES } from '../aisles'
import type { ItemActions } from '../itemActions'
import { useItemDisplay } from '../ShoppingItemPreview'

interface WebItemRowProps {
  item: ShoppingListItem
  /** The aisle card this row is shown in (may differ from `item.category` when that aisle is hidden). */
  aisle: ShoppingListItem['category']
  editor?: PresenceUser
  actions: ItemActions
}

const ICON_EDIT = 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z'
const ICON_MOVE = 'M3 7h13M3 12h9M3 17h13M19 9l3 3-3 3'
const ICON_CHECK = 'M5 12l5 5 9-10'
const ICON_TRASH = 'M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6'

const WebItemRow = ({ item, aisle, editor, actions }: WebItemRowProps) => {
  const { t } = useTranslation()
  const done = item.completed
  const locked = Boolean(editor)
  const { displayText, amount, name } = useItemDisplay(item)
  const { menu, toggleFromButton, openAtCursor, close } = useRowMenu()
  const [isEditing, setIsEditing] = useState(false)
  const [draft, setDraft] = useState(item.text)
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: item.id, disabled: done || locked || isEditing })

  const startEdit = () => {
    if (locked) return

    setDraft(item.text)
    setIsEditing(true)
    actions.onEditStart(item)
  }

  const finishEdit = () => {
    const trimmed = draft.trim()
    if (trimmed && trimmed !== item.text) actions.onRename(item, trimmed)

    setIsEditing(false)
    actions.onEditEnd()
  }

  const handleDraftKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') event.currentTarget.blur()
    if (event.key === 'Escape') {
      setIsEditing(false)
      actions.onEditEnd()
    }
  }

  const items: ContextMenuEntry[] = [
    {
      id: 'title',
      sectionTitle: name,
      message: amount || undefined,
    },
    {
      id: 'edit',
      label: t('shoppingList.editAmountOrName'),
      iconPath: ICON_EDIT,
      disabled: done || locked,
      onSelect: startEdit,
    },
    {
      id: 'move',
      label: t('shoppingList.moveToAisle'),
      iconPath: ICON_MOVE,
      disabled: done,
      items: actions.categories.map((category) => ({
        id: category,
        label: t(`shoppingList.categories.${category}`),
        icon: (
          <span
            aria-hidden="true"
            className="h-2.5 w-2.5 rounded-full"
            style={{ background: AISLE_STYLES[category].dot }}
          />
        ),
        checked: category === aisle,
        onSelect: () => actions.onMove(item, category),
      })),
    },
    {
      id: 'toggle',
      label: done
        ? t('shoppingList.markNotInCart')
        : t('shoppingList.markInCart'),
      iconPath: ICON_CHECK,
      disabled: locked,
      onSelect: () => actions.onToggle(item),
    },
    { id: 'separator', separator: true },
    {
      id: 'remove',
      label: t('shoppingList.removeItem'),
      iconPath: ICON_TRASH,
      destructive: true,
      onSelect: () => actions.onRemove(item),
    },
  ]

  // Only the pointer drag is wired to the row: keyboard Space/Enter must stay "toggle".
  const pointerListeners = Object.fromEntries(
    Object.entries(listeners ?? {}).filter(([key]) => key === 'onPointerDown')
  )

  const checkbox = (
    <span
      aria-hidden="true"
      className={`flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full border-2 transition-colors motion-reduce:transition-none ${
        done
          ? 'border-action bg-action text-white'
          : 'border-line-strong bg-surface-raised'
      }`}
    >
      {done && (
        <svg
          width="11"
          height="11"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="m5 12 5 5 9-10" />
        </svg>
      )}
    </span>
  )

  return (
    <div
      ref={setNodeRef}
      onContextMenu={isEditing ? undefined : openAtCursor}
      style={{
        transform: isDragging ? undefined : CSS.Translate.toString(transform),
        transition,
      }}
      className={`group relative rounded-xl transition-colors hover:bg-surface-card motion-reduce:transition-none ${
        menu ? 'bg-surface-card' : ''
      } ${isDragging ? 'opacity-0' : ''}`}
    >
      {isEditing ? (
        <div className="flex items-center gap-3 px-2.5 py-2">
          {checkbox}
          <input
            type="text"
            autoFocus
            value={draft}
            aria-label={t('shoppingList.editAmountOrName')}
            onChange={(event) => setDraft(event.target.value)}
            onBlur={finishEdit}
            onKeyDown={handleDraftKeyDown}
            className="min-w-0 flex-1 border-b border-action bg-transparent text-[15px] text-ink focus:outline-none"
          />
        </div>
      ) : (
        <button
          type="button"
          {...attributes}
          role="checkbox"
          aria-checked={done}
          aria-label={displayText}
          aria-disabled={locked}
          disabled={locked}
          {...pointerListeners}
          onClick={() => actions.onToggle(item)}
          className={`flex w-full touch-none items-center gap-3 rounded-xl px-2.5 py-2 pr-11 text-left focus-visible:outline-2 focus-visible:outline-action ${
            locked ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'
          }`}
        >
          {checkbox}
          <span
            className={`min-w-0 flex-1 text-[15px] ${
              done ? 'text-ink-placeholder line-through' : 'text-ink'
            }`}
          >
            {amount && <b className="font-extrabold">{amount} </b>}
            {name}
            {locked && editor && (
              <span className="mt-0.5 flex items-center gap-1 no-underline">
                <span
                  className="h-1.5 w-1.5 shrink-0 rounded-full"
                  style={{ backgroundColor: editor.color }}
                />
                <span className="text-[11px] text-ink-tertiary">
                  {t('shoppingList.presenceEditing', { name: editor.nickname })}
                </span>
              </span>
            )}
          </span>
        </button>
      )}
      {!isEditing && (
        <div
          className={`absolute right-1.5 top-1/2 -translate-y-1/2 transition-opacity focus-within:opacity-100 group-hover:opacity-100 motion-reduce:transition-none ${
            menu ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <RowMenu
            items={items}
            menu={menu}
            onToggle={toggleFromButton}
            onClose={close}
          />
        </div>
      )}
    </div>
  )
}

export default WebItemRow
