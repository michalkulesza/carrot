import { useState } from 'react'
import { DndContext, DragOverlay } from '@dnd-kit/core'
import { useTranslation } from 'react-i18next'
import PageHeader from '../../../components/PageHeader'
import { useAuth } from '../../../context/AuthContext'
import { AISLE_STYLES } from '../aisles'
import AddItemRow from '../AddItemRow'
import AisleCard from '../AisleCard'
import BuyAgainCard from '../BuyAgainCard'
import EmptyState from '../EmptyState'
import LoadingState from '../LoadingState'
import PresenceBar from '../PresenceBar'
import ShoppingItemPreview from '../ShoppingItemPreview'
import { useShoppingBoard } from '../useShoppingBoard'
import { useShoppingDrag } from '../useShoppingDrag'

/** Phone and tablet layout: the original single-column list with a docked add bar. */
const PhoneLayout = () => {
  const { t } = useTranslation()
  const { user } = useAuth()
  const board = useShoppingBoard()
  const {
    incompleteItems,
    aisles: allAisles,
    categoryOrder,
    buyAgain,
    isLoading,
    presence,
    preferences,
    setEditing,
    addItems,
    toggle,
    editText,
    remove,
    clearCompleted,
    total,
    done,
  } = board
  const [showCompletedOverride, setShowCompletedOverride] = useState<
    boolean | null
  >(null)
  const showCompleted =
    showCompletedOverride ?? preferences?.show_completed_shopping_items ?? false
  const aisles = allAisles.filter((aisle) => aisle.items.length > 0)
  const openAisles = aisles.filter((aisle) =>
    aisle.items.some((item) => !item.completed)
  )
  const shownAisles = showCompleted ? aisles : openAisles
  const doneAisles = aisles.filter((aisle) =>
    aisle.items.every((item) => item.completed)
  )
  const drag = useShoppingDrag(board, shownAisles)

  return (
    <>
      <PageHeader title={t('shoppingList.title')} />
      <div className="mx-auto max-w-[1640px] pb-[150px] text-ink md:pb-7">
        {isLoading ? (
          <LoadingState />
        ) : (
          <>
            <div className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-20 flex flex-col gap-2 border-b border-line bg-surface-raised px-5 pb-4 pt-3 md:static md:border-0 md:bg-transparent md:px-7 md:pb-0 md:pt-[22px]">
              <div className="flex items-baseline gap-2">
                <span className="text-[22px] font-extrabold">
                  {t('shoppingList.toGet', { count: incompleteItems.length })}
                </span>
                <span className="flex-1 text-sm font-semibold text-ink-secondary">
                  {t('shoppingList.inBasket', { done, total })}
                </span>
                {done > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowCompletedOverride(!showCompleted)}
                    aria-pressed={showCompleted}
                    className="text-[13px] font-bold text-action hover:underline"
                  >
                    {showCompleted
                      ? t('shoppingList.hideCompleted')
                      : t('shoppingList.showCompleted')}
                  </button>
                )}
                {done > 0 && (
                  <button
                    type="button"
                    onClick={() => clearCompleted.mutate()}
                    disabled={clearCompleted.isPending}
                    className="text-[13px] font-bold text-action hover:underline disabled:opacity-50"
                  >
                    {t('shoppingList.clearCompleted')}
                  </button>
                )}
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-control">
                <div
                  className="h-full rounded-full bg-action transition-[width] duration-300"
                  style={{ width: total ? `${(done / total) * 100}%` : '0%' }}
                />
              </div>
            </div>

            <div className="flex flex-col gap-3 px-3.5 pt-3.5 md:gap-[18px] md:px-7 md:pt-[18px]">
              <PresenceBar users={presence} currentUserId={user?.id} />
              <AddItemRow
                categories={categoryOrder}
                onAdd={(text, category) =>
                  addItems.mutate([{ id: crypto.randomUUID(), text, category }])
                }
              />

              {buyAgain.hasAny && (
                <BuyAgainCard
                  suggestions={buyAgain.visible}
                  onAdd={buyAgain.add}
                />
              )}

              {!showCompleted && doneAisles.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[13px] font-bold text-ink-secondary">
                    {t('shoppingList.doneLabel')}
                  </span>
                  {doneAisles.map(({ category }) => (
                    <span
                      key={category}
                      className="whitespace-nowrap rounded-full px-3 py-[5px] text-[13px] font-extrabold"
                      style={{
                        background: AISLE_STYLES[category].bg,
                        color: AISLE_STYLES[category].fg,
                      }}
                    >
                      ✓ {t(`shoppingList.categories.${category}`)}
                    </span>
                  ))}
                </div>
              )}

              <DndContext
                sensors={drag.sensors}
                collisionDetection={drag.collisionDetection}
                onDragStart={drag.handleDragStart}
                onDragOver={drag.handleDragOver}
                onDragEnd={drag.handleDragEnd}
                onDragCancel={drag.clearDrag}
              >
                <div className="grid grid-cols-1 items-start gap-3 md:grid-cols-[repeat(auto-fill,minmax(280px,1fr))] md:gap-3.5">
                  {drag.visibleAisles.map(({ category, items }) => (
                    <AisleCard
                      key={category}
                      category={category}
                      items={items}
                      presence={presence}
                      highlight={
                        !!drag.activeItem &&
                        drag.displayedCategory(drag.activeItem) !== category &&
                        !!drag.dragOrder?.[category]?.includes(
                          drag.activeItem.id
                        )
                      }
                      currentUserId={user?.id}
                      onToggle={(item) =>
                        toggle.mutate({
                          id: item.id,
                          completed: item.completed,
                        })
                      }
                      onEditText={(item, text) =>
                        editText.mutate({ id: item.id, text })
                      }
                      onEditStart={(item) => setEditing(item.id)}
                      onEditEnd={() => setEditing(null)}
                      onDelete={(item) => remove.mutate(item.id)}
                    />
                  ))}
                </div>
                <DragOverlay dropAnimation={null}>
                  {drag.activeItem ? (
                    <ShoppingItemPreview item={drag.activeItem} />
                  ) : null}
                </DragOverlay>
              </DndContext>

              {total === 0 && <EmptyState />}
            </div>
          </>
        )}
      </div>
    </>
  )
}

export default PhoneLayout
