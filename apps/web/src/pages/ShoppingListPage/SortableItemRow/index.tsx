import {
  memo,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react'
import { useTranslation } from 'react-i18next'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import type { PresenceUser, ShoppingListItem } from '@carrot/shared/types'
import RowMenu from '../../../components/RecipesTable/RowMenu'
import { useRowMenu } from '../../../components/RecipesTable/useRowMenu'
import type { ContextMenuEntry } from '../../../components/ContextMenu/types'
import { SHOPPING_ITEM_MAX_LENGTH } from '@carrot/shared/hooks/useShoppingList'
import { AISLE_STYLES } from '../aisles'
import { GripIcon, LockIcon } from '../Icons'
import { useItemDisplay } from '../useItemDisplay'
import { FIELD_FOCUS_RING, FOCUS_RING } from '../../../utils/focusRing'

const TOOLBAR_HOVER_DELAY_MS = 600
const ICON_EDIT = 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z'
const ICON_UP = 'M12 19V5M5 12l7-7 7 7'
const ICON_DOWN = 'M12 5v14M19 12l-7 7-7-7'
const ICON_TRASH = 'M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6'

interface ShoppingItemRowProps {
  item: ShoppingListItem
  locked: boolean
  editor?: PresenceUser
  sortable: boolean
  /** Position among the aisle's open rows, and how many there are (for Move up / Move down). */
  index: number
  openCount: number
  onToggle: () => void
  onEditText: (text: string) => void
  onEditStart: () => void
  onEditEnd: () => void
  onDelete: () => void
  /** Moves the row one place within its aisle: the tap alternative to dragging. */
  onReorder: (direction: 'up' | 'down') => void
}

const ShoppingItemRow = ({
  item,
  locked,
  editor,
  sortable,
  index,
  openCount,
  onToggle,
  onEditText,
  onEditStart,
  onEditEnd,
  onDelete,
  onReorder,
}: ShoppingItemRowProps) => {
  const { t } = useTranslation()
  const style = AISLE_STYLES[item.category]
  const done = item.completed
  const { displayText, amount, name } = useItemDisplay(item)
  const [toolsVisible, setToolsVisible] = useState(false)
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [isEditing, setIsEditing] = useState(false)
  const [draft, setDraft] = useState(item.text)
  const { menu, toggleFromButton, close } = useRowMenu()
  const toolsRef = useRef<HTMLDivElement>(null)
  const refocusMenu = useRef(false)
  // Escape cancels the edit; the input then unmounts and may still blur, which must not save it.
  const cancelledRef = useRef(false)
  const isEditingRef = useRef(false)
  const onEditEndRef = useRef(onEditEnd)
  useEffect(() => {
    isEditingRef.current = isEditing
    onEditEndRef.current = onEditEnd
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
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: item.id,
    disabled: !sortable,
    attributes: { roleDescription: t('a11y.dnd.sortable') },
  })

  const clearHoverTimer = () => {
    if (hoverTimer.current) clearTimeout(hoverTimer.current)
    hoverTimer.current = null
  }

  // The toolbar only appears after the pointer has rested on the row, so it
  // does not flash while moving across the list.
  const handleHoverStart = (event: PointerEvent<HTMLLIElement>) => {
    if (event.pointerType !== 'mouse') return
    clearHoverTimer()
    hoverTimer.current = setTimeout(
      () => setToolsVisible(true),
      TOOLBAR_HOVER_DELAY_MS
    )
  }

  const handleHoverEnd = () => {
    clearHoverTimer()
    setToolsVisible(false)
  }

  useEffect(() => clearHoverTimer, [])

  // A row that moves is re-inserted by React, which drops focus: put it back on the row's menu
  // button, where the user just chose Move up / Move down.
  useEffect(() => {
    if (!refocusMenu.current) return

    refocusMenu.current = false
    toolsRef.current
      ?.querySelector<HTMLElement>('button[aria-haspopup="menu"]')
      ?.focus()
  }, [index])

  const reorder = (direction: 'up' | 'down') => {
    refocusMenu.current = true
    onReorder(direction)
  }

  const handleEditStart = () => {
    if (locked) return

    cancelledRef.current = false
    setDraft(item.text)
    setIsEditing(true)
    onEditStart()
  }

  const handleEditEnd = () => {
    if (cancelledRef.current) return

    const trimmedText = draft.trim()
    if (trimmedText && trimmedText !== item.text) onEditText(trimmedText)

    setIsEditing(false)
    onEditEnd()
  }

  const handleDraftKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') event.currentTarget.blur()
    if (event.key === 'Escape') {
      cancelledRef.current = true
      setIsEditing(false)
      onEditEnd()
    }
  }

  const menuItems: ContextMenuEntry[] = [
    {
      id: 'edit',
      label: t('shoppingList.editAmountOrName'),
      iconPath: ICON_EDIT,
      disabled: done || locked,
      onSelect: handleEditStart,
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
    { id: 'separator', separator: true },
    {
      id: 'remove',
      label: t('shoppingList.removeItem'),
      iconPath: ICON_TRASH,
      destructive: true,
      onSelect: onDelete,
    },
  ]

  return (
    <li
      ref={setNodeRef}
      onPointerEnter={handleHoverStart}
      onPointerLeave={handleHoverEnd}
      style={{
        transform: isDragging ? undefined : CSS.Translate.toString(transform),
        transition,
      }}
      className={`group relative flex items-center gap-3 border-b border-line -mx-3 px-3.5 py-3 last:border-b-0 hover:bg-surface-card md:py-2 ${
        done ? 'opacity-75' : ''
      } ${isDragging ? 'opacity-0' : ''}`}
    >
      <button
        type="button"
        role="checkbox"
        data-shopping-item={item.id}
        aria-checked={done}
        aria-label={displayText}
        aria-disabled={locked}
        disabled={locked}
        onClick={locked ? undefined : onToggle}
        className={`relative flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 transition-all duration-200 before:absolute before:-inset-1 before:content-[''] motion-reduce:transition-none md:h-5 md:w-5 ${FOCUS_RING} ${
          locked ? 'cursor-not-allowed opacity-40' : ''
        }`}
        style={{
          borderColor: done ? style.dot : 'var(--color-input-border)',
          background: done ? style.dot : 'var(--color-surface-raised)',
        }}
      >
        {done && (
          <svg
            width="12"
            height="12"
            viewBox="0 0 24 24"
            fill="none"
            stroke="#fff"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="m5 12 5 5 9-10" />
          </svg>
        )}
      </button>

      <div className="min-w-0 flex-1">
        {isEditing ? (
          <input
            type="text"
            autoFocus
            value={draft}
            maxLength={SHOPPING_ITEM_MAX_LENGTH}
            onChange={(event) => setDraft(event.target.value)}
            onBlur={handleEditEnd}
            onKeyDown={handleDraftKeyDown}
            className={`w-full border-b border-action bg-transparent text-input md:text-body ${FIELD_FOCUS_RING}`}
          />
        ) : (
          // The checkbox beside it does the same thing and is the keyboard and screen-reader
          // control; this larger tap target would only be a second, identical tab stop.
          <button
            type="button"
            tabIndex={-1}
            aria-hidden="true"
            onClick={locked ? undefined : onToggle}
            className={`w-full text-left text-body ${
              done ? 'text-ink-tertiary line-through' : 'text-ink'
            }`}
          >
            {amount && (
              <b
                className={`font-extrabold ${done ? 'text-ink-tertiary' : 'text-ink'}`}
              >
                {amount}{' '}
              </b>
            )}
            {name}
          </button>
        )}
        {/* Outside the aria-hidden button above, so "Ann is editing" is announced. */}
        {locked && editor && (
          <span className="mt-0.5 flex items-center gap-1">
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 shrink-0 rounded-full"
              style={{ backgroundColor: editor.color }}
            />
            <span className="text-label text-ink-tertiary">
              {t('shoppingList.presenceEditing', { name: editor.nickname })}
            </span>
          </span>
        )}
      </div>

      {!isEditing && (
        <div
          ref={toolsRef}
          className={`absolute right-2.5 top-1/2 flex -translate-y-1/2 items-center gap-0.5 rounded-lg border border-line bg-surface-raised px-1 py-0.5 shadow-row-actions transition-opacity duration-150 focus-within:pointer-events-auto focus-within:opacity-100 [@media(hover:none)]:pointer-events-auto [@media(hover:none)]:opacity-100 ${
            toolsVisible
              ? 'pointer-events-auto opacity-100'
              : 'pointer-events-none opacity-0'
          }`}
        >
          <RowMenu
            title={displayText}
            items={menuItems}
            menu={menu}
            onToggle={toggleFromButton}
            onClose={close}
          />
          {sortable &&
            (locked ? (
              <div className="flex h-7 w-7 items-center justify-center text-ink-tertiary">
                <LockIcon />
              </div>
            ) : (
              <button
                type="button"
                {...attributes}
                {...listeners}
                aria-label={`${t('recipes.dragToReorder')}: ${displayText}`}
                className={`flex h-7 w-7 cursor-grab touch-none items-center justify-center rounded text-ink-tertiary transition-colors hover:text-ink-secondary active:cursor-grabbing motion-reduce:transition-none ${FOCUS_RING}`}
              >
                <GripIcon />
              </button>
            ))}
        </div>
      )}
    </li>
  )
}

export default memo(ShoppingItemRow)
