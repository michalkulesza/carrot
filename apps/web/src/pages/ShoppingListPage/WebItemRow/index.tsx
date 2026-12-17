import { memo, useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import type { PresenceUser, ShoppingListItem } from '@carrot/shared/types'
import RowMenu from '../../../components/RecipesTable/RowMenu'
import { useRowMenu } from '../../../components/RecipesTable/useRowMenu'
import type { ContextMenuEntry } from '../../../components/ContextMenu/types'
import { SHOPPING_ITEM_MAX_LENGTH } from '@carrot/shared/hooks/useShoppingList'
import { AISLE_STYLES } from '../aisles'
import type { ItemActions } from '../itemActions'
import { FIELD_FOCUS_RING, FOCUS_RING } from '../../../utils/focusRing'
import { GripIcon } from '../Icons'
import { useItemDisplay } from '../useItemDisplay'

interface WebItemRowProps {
  item: ShoppingListItem
  /** The aisle card this row is shown in (may differ from `item.category` when that aisle is hidden). */
  aisle: ShoppingListItem['category']
  editor?: PresenceUser
  actions: ItemActions
  /** Position among the aisle's open rows, and how many there are (for Move up / Move down). */
  index: number
  openCount: number
}

const ICON_EDIT = 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z'
const ICON_MOVE = 'M3 7h13M3 12h9M3 17h13M19 9l3 3-3 3'
const ICON_CHECK = 'M5 12l5 5 9-10'
const ICON_UP = 'M12 19V5M5 12l7-7 7 7'
const ICON_DOWN = 'M12 5v14M19 12l-7 7-7-7'
const ICON_TRASH = 'M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6'

const WebItemRow = ({
  item,
  aisle,
  editor,
  actions,
  index,
  openCount,
}: WebItemRowProps) => {
  const { t } = useTranslation()
  const done = item.completed
  const locked = Boolean(editor)
  const { displayText, amount, name } = useItemDisplay(item)
  const { menu, toggleFromButton, openAtCursor, close } = useRowMenu()
  const [isEditing, setIsEditing] = useState(false)
  const [draft, setDraft] = useState(item.text)
  const menuWrapRef = useRef<HTMLDivElement>(null)
  const refocusMenu = useRef(false)
  // Escape cancels the edit; the input then unmounts and may still blur, which must not save it.
  const cancelledRef = useRef(false)
  const isEditingRef = useRef(false)
  const onEditEndRef = useRef(actions.onEditEnd)
  useEffect(() => {
    isEditingRef.current = isEditing
    onEditEndRef.current = actions.onEditEnd
  })
  // A row that unmounts mid-edit (deleted by someone else, list reshuffled) must release its edit lock.
  useEffect(
    () => () => {
      if (!isEditingRef.current) return

      cancelledRef.current = true
      onEditEndRef.current()
    },
    []
  )
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: item.id,
    disabled: done || locked || isEditing,
    attributes: { roleDescription: t('a11y.dnd.sortable') },
  })

  // A row that moves up or down is re-inserted by React, which drops focus: put it back on the
  // row's menu button, where the keyboard user just chose Move up / Move down.
  useEffect(() => {
    if (!refocusMenu.current) return

    refocusMenu.current = false
    menuWrapRef.current
      ?.querySelector<HTMLElement>('button[aria-haspopup="menu"]')
      ?.focus()
  }, [index])

  const reorder = (direction: 'up' | 'down') => {
    refocusMenu.current = true
    actions.onReorder(item, aisle, direction)
  }

  const startEdit = () => {
    if (locked) return

    cancelledRef.current = false
    setDraft(item.text)
    setIsEditing(true)
    actions.onEditStart(item)
  }

  const finishEdit = () => {
    if (cancelledRef.current) return

    const trimmed = draft.trim()
    if (trimmed && trimmed !== item.text) actions.onRename(item, trimmed)

    setIsEditing(false)
    actions.onEditEnd()
  }

  const handleDraftKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') event.currentTarget.blur()
    if (event.key === 'Escape') {
      cancelledRef.current = true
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
      id: 'move-up',
      label: t('a11y.planning.moveUp'),
      iconPath: ICON_UP,
      disabled: done || locked || index <= 0,
      onSelect: () => reorder('up'),
    },
    {
      id: 'move-down',
      label: t('a11y.planning.moveDown'),
      iconPath: ICON_DOWN,
      disabled: done || locked || index < 0 || index >= openCount - 1,
      onSelect: () => reorder('down'),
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

  const canDrag = !done && !locked

  // Only the mouse and touch (long-press) drag is wired to the row: keyboard Space/Enter must stay "toggle".
  // The row is a checkbox, so none of dnd-kit's "sortable" button attributes go on it (they would
  // announce it as a draggable button). Dragging by keyboard lives on the grip button instead.
  const pointerListeners = Object.fromEntries(
    Object.entries(listeners ?? {}).filter(
      ([key]) => key === 'onMouseDown' || key === 'onTouchStart'
    )
  )

  const checkbox = (
    <span
      aria-hidden="true"
      className={`flex h-5.5 w-5.5 shrink-0 items-center justify-center rounded-full border-2 transition-colors motion-reduce:transition-none ${
        done
          ? 'border-action bg-action text-action-foreground'
          : 'border-input-border bg-surface-raised'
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
    <li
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
            maxLength={SHOPPING_ITEM_MAX_LENGTH}
            aria-label={t('shoppingList.editAmountOrName')}
            onChange={(event) => setDraft(event.target.value)}
            onBlur={finishEdit}
            onKeyDown={handleDraftKeyDown}
            className={`min-w-0 flex-1 border-b border-action bg-transparent text-input md:text-body text-ink ${FIELD_FOCUS_RING}`}
          />
        </div>
      ) : (
        <button
          type="button"
          tabIndex={attributes.tabIndex}
          role="checkbox"
          data-shopping-item={item.id}
          aria-checked={done}
          aria-label={displayText}
          aria-disabled={locked}
          disabled={locked}
          {...pointerListeners}
          onClick={() => actions.onToggle(item)}
          className={`flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left ${FOCUS_RING} ${canDrag ? 'pr-19' : 'pr-11'} ${
            locked ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'
          }`}
        >
          {checkbox}
          <span
            className={`min-w-0 flex-1 text-body ${
              done ? 'text-ink-tertiary line-through' : 'text-ink'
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
                <span className="text-label text-ink-tertiary">
                  {t('shoppingList.presenceEditing', { name: editor.nickname })}
                </span>
              </span>
            )}
          </span>
        </button>
      )}
      {!isEditing && (
        <div
          ref={menuWrapRef}
          className={`absolute right-1.5 top-1/2 flex -translate-y-1/2 items-center transition-opacity focus-within:opacity-100 group-hover:opacity-100 group-focus-within:opacity-100 pointer-coarse:opacity-100 motion-reduce:transition-none ${
            menu ? 'opacity-100' : 'opacity-0'
          }`}
        >
          {canDrag && (
            <button
              type="button"
              ref={setActivatorNodeRef}
              {...attributes}
              {...listeners}
              aria-label={t('a11y.planning.reorderItem', { name })}
              className={`flex h-7.5 w-7.5 cursor-grab touch-none items-center justify-center rounded-badge text-ink-secondary transition-colors hover:bg-control hover:text-ink active:cursor-grabbing motion-reduce:transition-none ${FOCUS_RING}`}
            >
              <GripIcon />
            </button>
          )}
          <RowMenu
            title={displayText}
            items={items}
            menu={menu}
            onToggle={toggleFromButton}
            onClose={close}
          />
        </div>
      )}
    </li>
  )
}

export default memo(WebItemRow)
