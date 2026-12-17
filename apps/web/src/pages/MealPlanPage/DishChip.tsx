import { memo, useCallback, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { isOptimisticEntry } from '@carrot/shared/hooks/useMealPlanMutations'
import type { MealPlanEntry } from '@carrot/shared/types'
import AddToListPopover from '../../components/AddToListPopover'
import ContextMenu, {
  CONTEXT_MENU_TRIGGER_ATTRIBUTE,
} from '../../components/ContextMenu'
import { toAnchor } from '../../components/ContextMenu/helpers'
import type { ContextMenuAnchor } from '../../components/ContextMenu/types'
import DishThumb from './DishThumb'
import { buildDishMenu } from './buildDishMenu'
import { entryTitle } from './dishEntry'
import type { DishActions } from './dishActions'
import { dishMeta } from './dishMeta'
import { ENTRY_DRAG_TYPE } from './dragTypes'
import { formatDayLabel } from './helpers'
import { FOCUS_RING } from '../../utils/focusRing'

interface DishChipProps {
  entry: MealPlanEntry
  actions: DishActions
}

/** One planned dish: click or right-click opens its menu; drag it onto another day to move it. */
const DishChip = ({ entry, actions }: DishChipProps) => {
  const { t, i18n } = useTranslation()
  const chipRef = useRef<HTMLButtonElement>(null)
  const [menuAnchor, setMenuAnchor] = useState<ContextMenuAnchor | null>(null)
  const [listAnchor, setListAnchor] = useState<ContextMenuAnchor | null>(null)
  const [lastChipAnchor, setLastChipAnchor] =
    useState<ContextMenuAnchor | null>(null)
  const [dragging, setDragging] = useState(false)
  const title = entryTitle(entry)
  // Still being saved: its real id isn't known yet, so it can't be opened, moved or deleted.
  const isSaving = isOptimisticEntry(entry)

  const closeMenu = useCallback(() => setMenuAnchor(null), [])
  // The popover opens from a menu row that has already unmounted, so hand focus back to the chip.
  const closeList = useCallback(() => {
    setListAnchor(null)
    chipRef.current?.focus()
  }, [])
  const openList = useCallback(
    () => setListAnchor(lastChipAnchor),
    [lastChipAnchor]
  )

  const items = useMemo(
    () => buildDishMenu(entry, t, actions, openList),
    [entry, t, actions, openList]
  )

  const openMenu = (toggle: boolean) => {
    if (isSaving || !chipRef.current) return

    const next = toAnchor(chipRef.current.getBoundingClientRect())
    setLastChipAnchor(next)
    setMenuAnchor((current) => (toggle && current ? null : next))
  }
  const handleClick = (event: React.MouseEvent) => {
    event.stopPropagation()
    openMenu(true)
  }
  const handleContextMenu = (event: React.MouseEvent) => {
    event.preventDefault()
    event.stopPropagation()
    openMenu(false)
  }
  const handleDragStart = (event: React.DragEvent) => {
    if (isSaving) {
      event.preventDefault()

      return
    }
    event.dataTransfer.setData(ENTRY_DRAG_TYPE, entry.id)
    event.dataTransfer.effectAllowed = 'move'
    setDragging(true)
  }
  const handleDragEnd = () => setDragging(false)

  return (
    <>
      <button
        ref={chipRef}
        type="button"
        data-dish-entry={entry.id}
        draggable={!isSaving}
        aria-busy={isSaving || undefined}
        {...{ [CONTEXT_MENU_TRIGGER_ATTRIBUTE]: '' }}
        aria-haspopup={isSaving ? undefined : 'menu'}
        aria-expanded={menuAnchor !== null}
        onClick={handleClick}
        onContextMenu={handleContextMenu}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        className={`flex max-w-65 min-w-0 ${isSaving ? 'cursor-progress opacity-70' : 'cursor-pointer'} items-center gap-2.5 rounded-control py-1.5 pl-1.5 pr-2.5 text-left transition-colors motion-reduce:transition-none ${FOCUS_RING} ${
          menuAnchor ? 'bg-control' : 'bg-surface-card hover:bg-control'
        } ${dragging ? 'opacity-40' : ''}`}
      >
        <DishThumb entry={entry} />
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-sm font-bold text-ink">{title}</span>
          <span className="truncate text-xs text-ink-secondary">
            {dishMeta(entry, t)}
          </span>
        </span>
      </button>
      {menuAnchor && (
        <ContextMenu
          items={items}
          anchor={menuAnchor}
          ariaLabel={title}
          placement="below-start"
          onClose={closeMenu}
        />
      )}
      {listAnchor && entry.recipe && (
        <AddToListPopover
          recipeId={entry.recipe.id}
          initialRecipe={entry.recipe}
          contextLabel={formatDayLabel(entry.date, i18n.language)}
          anchor={listAnchor}
          onClose={closeList}
        />
      )}
    </>
  )
}

export default memo(DishChip)
