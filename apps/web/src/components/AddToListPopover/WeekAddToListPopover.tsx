import { useCallback, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { usePreferences } from '@carrot/shared/hooks/usePreferences'
import { useShoppingList } from '@carrot/shared/hooks/useShoppingList'
import type { RecipeOut } from '@carrot/shared/types'
import PopupSurface from '../PopupSurface'
import ContextMenuIcon from '../ContextMenu/ContextMenuIcon'
import { anchoredStyle } from '../../utils/anchoredPlacement'
import type { ContextMenuAnchor } from '../ContextMenu/types'
import IngredientRow from './IngredientRow'
import PopoverFooter from './PopoverFooter'
import PopoverListSkeleton from './PopoverListSkeleton'
import SelectionBar from './SelectionBar'
import {
  buildRows,
  getServingScale,
  isRowChecked,
  toInputs,
  type IngredientRow as IngredientRowData,
} from './helpers'
import { useAddSelected } from './useAddSelected'
import { usePopoverBehavior } from './usePopoverBehavior'
import { usePopoverPlacement } from './usePopoverPlacement'

interface WeekAddToListPopoverProps {
  /** Distinct recipes to shop for, in plan order. */
  recipes: RecipeOut[]
  title: string
  subtitle: string
  /** The trigger's box (viewport coordinates). */
  anchor: ContextMenuAnchor
  onClose: () => void
}

interface RecipeGroup {
  recipe: RecipeOut
  rows: IngredientRowData[]
}

const DIVIDER = <div className="h-px bg-line" />

/**
 * Multi-recipe variant of AddToListPopover: the ingredients of every recipe, grouped per recipe,
 * with one select all / none and a single add. Mount it while open; unmount on `onClose`.
 */
const WeekAddToListPopover = ({
  recipes,
  title,
  subtitle,
  anchor,
  onClose,
}: WeekAddToListPopoverProps) => {
  const { preferences, isLoading: preferencesLoading } = usePreferences()
  const { items: listItems, isLoading: listLoading } = useShoppingList()
  const panelRef = useRef<HTMLDivElement>(null)
  const [overrides, setOverrides] = useState<ReadonlyMap<string, boolean>>(
    new Map()
  )

  const listPending = preferencesLoading || listLoading
  const { add, pending } = useAddSelected(onClose)
  usePopoverBehavior(panelRef, onClose)
  const position = usePopoverPlacement(panelRef, anchor)

  const unitSystem = preferences?.unit_system ?? 'metric'
  const groups = useMemo<RecipeGroup[]>(
    () =>
      recipes.map((recipe) => {
        const servings =
          preferences?.recipe_serving_overrides?.[recipe.id] ?? recipe.servings
        const rows = buildRows(
          recipe,
          unitSystem,
          getServingScale(recipe.servings, servings),
          listItems
        ).map((row) => ({ ...row, key: `${recipe.id}:${row.key}` }))

        return { recipe, rows }
      }),
    [recipes, preferences, unitSystem, listItems]
  )
  const rows = useMemo(() => groups.flatMap((group) => group.rows), [groups])
  const selectedCount = rows.filter((row) =>
    isRowChecked(row, overrides)
  ).length

  const handleToggle = useCallback(
    (key: string) => {
      const row = rows.find((candidate) => candidate.key === key)
      if (!row) return

      setOverrides((current) =>
        new Map(current).set(key, !isRowChecked(row, current))
      )
    },
    [rows]
  )
  const setAll = useCallback(
    (checked: boolean) =>
      setOverrides(new Map(rows.map((row) => [row.key, checked]))),
    [rows]
  )
  const handleSelectAll = useCallback(() => setAll(true), [setAll])
  const handleSelectNone = useCallback(() => setAll(false), [setAll])
  const handleAdd = useCallback(
    () => void add(toInputs(rows, overrides)),
    [add, rows, overrides]
  )

  return createPortal(
    <PopupSurface
      ref={panelRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-week-to-list-title"
      tabIndex={-1}
      style={anchoredStyle(position)}
      className={`${position ? '' : 'invisible '}fixed z-popup box-border w-[min(400px,calc(100vw-16px))] flex max-h-[min(70dvh,calc(100dvh-16px))] flex-col gap-1.5 rounded-popup bg-surface-overlay p-3.5 font-sans shadow-menu-panel outline-none`}
    >
      <div className="flex items-center gap-3 px-0.5 pb-1.5">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-action-tint text-action-tint-ink">
          <ContextMenuIcon
            path="M3 4h2l2.4 11h10.2L20 8H6.2M9 20h.01M17 20h.01"
            size={20}
          />
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <b id="add-week-to-list-title" className="text-body text-ink">
            {title}
          </b>
          <span className="truncate text-xs text-ink-secondary">
            {subtitle}
          </span>
        </div>
      </div>
      {DIVIDER}
      {listPending ? (
        <PopoverListSkeleton />
      ) : (
        <>
          <SelectionBar
            selected={selectedCount}
            total={rows.length}
            onSelectAll={handleSelectAll}
            onSelectNone={handleSelectNone}
          />
          {DIVIDER}
          <div className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1">
            {groups.map(({ recipe, rows: groupRows }) => (
              <section
                key={recipe.id}
                aria-labelledby={`add-week-${recipe.id}`}
              >
                <h3
                  id={`add-week-${recipe.id}`}
                  className="truncate px-1 pb-0.5 pt-2.5 text-label font-extrabold uppercase tracking-caps text-ink-tertiary"
                >
                  {recipe.title}
                </h3>
                {groupRows.map((row) => (
                  <IngredientRow
                    key={row.key}
                    row={row}
                    checked={isRowChecked(row, overrides)}
                    onToggle={handleToggle}
                  />
                ))}
              </section>
            ))}
          </div>
        </>
      )}
      <PopoverFooter
        count={listPending ? 0 : selectedCount}
        pending={pending}
        onCancel={onClose}
        onAdd={handleAdd}
      />
    </PopupSurface>,
    document.body
  )
}

export default WeekAddToListPopover
