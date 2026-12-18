import { createUuid } from '@carrot/shared/utils/randomId'
import { DndContext, DragOverlay } from '@dnd-kit/core'
import { useTranslation } from 'react-i18next'
import { useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../../../context/useAuth'
import AddBar from '../AddBar'
import BuyAgainCard from '../BuyAgainCard'
import BuyAgainCardSkeleton from '../BuyAgainCardSkeleton'
import SkeletonRegion from '../../../components/Skeleton/SkeletonRegion'
import DesktopEmptyState from '../DesktopEmptyState'
import DesktopError from '../DesktopError'
import DesktopHeader from '../DesktopHeader'
import DesktopSkeleton from '../DesktopSkeleton'
import MealsCard from '../MealsCard'
import ProgressCard from '../ProgressCard'
import ShoppingItemPreview from '../ShoppingItemPreview'
import WebAisleCard from '../WebAisleCard'
import { printShoppingList } from '../printShoppingList'
import { useAisleCollapse } from '../useAisleCollapse'
import { useDesktopActions } from '../useDesktopActions'
import { useShoppingBoard } from '../useShoppingBoard'
import { useShoppingDrag } from '../useShoppingDrag'
import { useWeekMeals } from '../useWeekMeals'

const SHOPPING_LIST_KEY = ['shopping-list'] as const

/** Desktop layout: add bar, progress and aisle cards on the left; this week's meals and Buy again on the right. */
const DesktopLayout = () => {
  const { t } = useTranslation()
  const { user } = useAuth()
  const qc = useQueryClient()
  const board = useShoppingBoard()
  const { aisles, buyAgain, presence, addItems, clearCompleted } = board
  const { isLoading, error, total, done } = board
  const drag = useShoppingDrag(board, aisles)
  const { itemActions, clearDone, uncheckAll, clearAll } =
    useDesktopActions(board)
  const collapse = useAisleCollapse()
  const meals = useWeekMeals()

  const hasLoadError = Boolean(error) && total === 0
  const handleRetry = () =>
    void qc.invalidateQueries({ queryKey: SHOPPING_LIST_KEY })
  const handleAdd = (
    text: string,
    category: Parameters<typeof itemActions.onAddToAisle>[0]
  ) => addItems.mutate([{ id: createUuid(), text, category }])

  const renderMain = () => {
    if (isLoading)
      return (
        <SkeletonRegion className="flex flex-col gap-4">
          <DesktopSkeleton />
        </SkeletonRegion>
      )
    if (hasLoadError) return <DesktopError onRetry={handleRetry} />

    return (
      <>
        <AddBar onAdd={handleAdd} />
        {total === 0 ? (
          <DesktopEmptyState />
        ) : (
          <ProgressCard
            done={done}
            total={total}
            isClearing={clearCompleted.isPending}
            onClearDone={clearDone}
          />
        )}
        <DndContext
          sensors={drag.sensors}
          accessibility={drag.accessibility}
          collisionDetection={drag.collisionDetection}
          onDragStart={drag.handleDragStart}
          onDragOver={drag.handleDragOver}
          onDragEnd={drag.handleDragEnd}
          onDragCancel={drag.clearDrag}
        >
          <div className="columns-2 gap-4">
            {drag.visibleAisles.map(({ category, items }) => (
              <WebAisleCard
                key={category}
                category={category}
                items={items}
                presence={presence}
                currentUserId={user?.id}
                isCollapsed={collapse.isCollapsed(category)}
                isDropTarget={
                  !!drag.activeItem &&
                  drag.displayedCategory(drag.activeItem) !== category &&
                  !!drag.dragOrder?.[category]?.includes(drag.activeItem.id)
                }
                actions={itemActions}
                onToggleCollapsed={collapse.toggle}
              />
            ))}
          </div>
          <DragOverlay dropAnimation={null}>
            {drag.activeItem ? (
              <ShoppingItemPreview item={drag.activeItem} />
            ) : null}
          </DragOverlay>
        </DndContext>
      </>
    )
  }

  return (
    <div className="mx-auto flex max-w-page flex-col gap-5 px-7 pb-10 pt-6 text-ink">
      <DesktopHeader
        presence={presence}
        currentUserId={user?.id}
        doneCount={done}
        total={total}
        onPrint={() => printShoppingList(aisles)}
        onClearDone={clearDone}
        onUncheckAll={uncheckAll}
        onClearAll={clearAll}
      />
      <div className="flex items-start gap-6">
        {/* A div, not <main>: the app shell already provides the page's single <main>. */}
        <div className="flex min-w-0 flex-1 flex-col gap-4">{renderMain()}</div>
        <aside
          aria-label={t('shoppingList.sidePanel')}
          className="flex w-rail shrink-0 flex-col gap-4"
        >
          <MealsCard
            entries={meals.entries}
            todayIso={meals.todayIso}
            isLoading={meals.isLoading}
            hasError={Boolean(meals.error)}
            onToggleShopped={meals.toggleShopped}
          />
          {buyAgain.hasAny ? (
            <BuyAgainCard suggestions={buyAgain.visible} onAdd={buyAgain.add} />
          ) : (
            buyAgain.isLoading && (
              <SkeletonRegion>
                <BuyAgainCardSkeleton />
              </SkeletonRegion>
            )
          )}
        </aside>
      </div>
    </div>
  )
}

export default DesktopLayout
