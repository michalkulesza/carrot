import { memo, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useDroppable } from '@dnd-kit/core'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import type {
  PresenceUser,
  ShoppingCategory,
  ShoppingListItem,
} from '@carrot/shared/types'
import ContextMenu from '../../../components/ContextMenu'
import { useRowMenu } from '../../../components/RecipesTable/useRowMenu'
import { useLongPress } from '../../../hooks/useLongPress'
import type { ContextMenuEntry } from '../../../components/ContextMenu/types'
import { AISLE_STYLES } from '../aisles'
import { AISLE_DROP_PREFIX } from '../aisleDrop'
import AddToAisleRow from '../AddToAisleRow'
import type { ItemActions } from '../itemActions'
import WebItemRow from '../WebItemRow'
import AisleHeader from './AisleHeader'

interface WebAisleCardProps {
  category: ShoppingCategory
  items: ShoppingListItem[]
  presence: PresenceUser[]
  currentUserId?: string
  isCollapsed: boolean
  isDropTarget: boolean
  actions: ItemActions
  onToggleCollapsed: (category: ShoppingCategory) => void
}

const ICON_CHECK = 'M5 12l5 5 9-10'
const ICON_UNDO = 'M3 7v6h6M3 13a9 9 0 1 0 3-7.7'
const ICON_COLLAPSE = 'M6 9l6 6 6-6'
const ICON_TRASH = 'M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6'

const WebAisleCard = ({
  category,
  items,
  presence,
  currentUserId,
  isCollapsed,
  isDropTarget,
  actions,
  onToggleCollapsed,
}: WebAisleCardProps) => {
  const { t } = useTranslation()
  const style = AISLE_STYLES[category]
  const { menu, openAtCursor, openAtPoint, close } = useRowMenu()
  const longPress = useLongPress(openAtPoint)
  const { setNodeRef } = useDroppable({ id: `${AISLE_DROP_PREFIX}${category}` })
  const open = items.filter((item) => !item.completed)
  const done = items.length - open.length
  const openIndex = new Map(open.map((item, index) => [item.id, index]))
  const ordered = [...open, ...items.filter((item) => item.completed)]
  const aisleName = t(`shoppingList.categories.${category}`)

  const menuItems = useMemo<ContextMenuEntry[]>(
    () => [
      {
        id: 'check-all',
        label: t('shoppingList.markAllInCart'),
        iconPath: ICON_CHECK,
        disabled: open.length === 0,
        onSelect: () => actions.onSetAisleDone(category, true),
      },
      {
        id: 'uncheck-all',
        label: t('shoppingList.uncheckAll'),
        iconPath: ICON_UNDO,
        disabled: done === 0,
        onSelect: () => actions.onSetAisleDone(category, false),
      },
      {
        id: 'collapse',
        label: isCollapsed
          ? t('shoppingList.expandAisle')
          : t('shoppingList.collapseAisle'),
        iconPath: ICON_COLLAPSE,
        onSelect: () => onToggleCollapsed(category),
      },
      { id: 'separator', separator: true },
      {
        id: 'clear-done',
        label: t('shoppingList.clearDoneInAisle'),
        iconPath: ICON_TRASH,
        destructive: true,
        disabled: done === 0,
        onSelect: () => actions.onClearAisleDone(category),
      },
    ],
    [t, open.length, done, isCollapsed, category, actions, onToggleCollapsed]
  )

  return (
    <section
      ref={setNodeRef}
      className="mb-4 break-inside-avoid rounded-card border bg-surface-raised p-2 shadow-grid-card transition-colors motion-reduce:transition-none"
      style={{
        borderColor: isDropTarget ? style.dot : 'var(--color-line)',
        background: isDropTarget ? style.bg : undefined,
      }}
    >
      <AisleHeader
        category={category}
        done={done}
        total={items.length}
        isCollapsed={isCollapsed}
        onToggleCollapsed={() => onToggleCollapsed(category)}
        onContextMenu={openAtCursor}
        longPress={longPress}
      />
      {!isCollapsed && (
        <div className="mt-0.5 flex flex-col">
          <SortableContext
            items={open.map((item) => item.id)}
            strategy={verticalListSortingStrategy}
          >
            <ul>
              {ordered.map((item) => (
                <WebItemRow
                  key={item.id}
                  item={item}
                  aisle={category}
                  index={openIndex.get(item.id) ?? -1}
                  openCount={open.length}
                  editor={presence.find(
                    (user) =>
                      user.item_id === item.id && user.user_id !== currentUserId
                  )}
                  actions={actions}
                />
              ))}
            </ul>
          </SortableContext>
          <AddToAisleRow
            aisleName={aisleName}
            onAdd={(text) => actions.onAddToAisle(category, text)}
          />
        </div>
      )}
      {menu && (
        <ContextMenu
          key={menu.key}
          items={menuItems}
          anchor={menu.anchor}
          ariaLabel={aisleName}
          onClose={close}
        />
      )}
    </section>
  )
}

export default memo(WebAisleCard)
