import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { usePreferences } from '@carrot/shared/hooks/usePreferences'
import { useRecipe } from '@carrot/shared/hooks/useRecipes'
import { useShoppingList } from '@carrot/shared/hooks/useShoppingList'
import type { RecipeOut } from '@carrot/shared/types'
import { useHousehold } from '../../context/HouseholdContext'
import PopupSurface from '../PopupSurface'
import type { ContextMenuAnchor } from '../ContextMenu/types'
import IngredientRow from './IngredientRow'
import PopoverFooter from './PopoverFooter'
import PopoverHeader from './PopoverHeader'
import SelectionBar from './SelectionBar'
import { buildRows, getServingScale, isRowChecked, toInputs } from './helpers'
import {
  POPOVER_WIDTH,
  VIEWPORT_MARGIN,
  placePopover,
  type PopoverPlacement,
  type PopoverPosition,
} from './placement'
import { useAddSelected } from './useAddSelected'
import { usePopoverBehavior } from './usePopoverBehavior'

interface AddToListPopoverProps {
  recipeId: string
  /** Shown after the recipe title, e.g. "Wed 9". */
  contextLabel?: string
  defaultServings?: number | null
  /** The trigger's box (viewport coordinates). */
  anchor: ContextMenuAnchor
  /** 'overlay' opens on top of the anchor instead of below it. */
  placement?: PopoverPlacement
  /** Optional already-loaded recipe so the list shows without a fetch. */
  initialRecipe?: RecipeOut
  onClose: () => void
  onAdded?: () => void
}

const DIVIDER = <div className="h-px bg-divider" />

/**
 * "Add to shopping list" popover (design L1): pick the ingredients and servings, then add them to
 * the active household's list. Mount it while open; unmount on `onClose`.
 */
const AddToListPopover = ({
  recipeId,
  contextLabel,
  defaultServings,
  anchor,
  placement,
  initialRecipe,
  onClose,
  onAdded,
}: AddToListPopoverProps) => {
  const { t } = useTranslation()
  const { activeHouseholdId, activeHousehold } = useHousehold()
  const { preferences } = usePreferences()
  const { items: listItems } = useShoppingList()
  const {
    data: recipe,
    isLoading,
    error,
  } = useRecipe(recipeId, activeHouseholdId ?? 'personal', initialRecipe)
  const panelRef = useRef<HTMLDivElement>(null)
  const [position, setPosition] = useState<PopoverPosition | null>(null)
  const [servingsOverride, setServingsOverride] = useState<number | null>(null)
  const [overrides, setOverrides] = useState<ReadonlyMap<string, boolean>>(
    new Map()
  )

  const handleDone = useCallback(() => {
    onAdded?.()
    onClose()
  }, [onAdded, onClose])
  const { add, pending } = useAddSelected(handleDone)
  usePopoverBehavior(panelRef, onClose)

  const recipeServings = recipe?.servings ?? null
  const baseServings =
    defaultServings ??
    preferences?.recipe_serving_overrides?.[recipeId] ??
    recipeServings
  const servings = recipeServings ? (servingsOverride ?? baseServings) : null
  const unitSystem = preferences?.unit_system ?? 'metric'
  const rows = useMemo(
    () =>
      recipe
        ? buildRows(
            recipe,
            unitSystem,
            getServingScale(recipeServings, servings),
            listItems
          )
        : [],
    [recipe, unitSystem, recipeServings, servings, listItems]
  )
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

  // Re-place whenever the content (and so the panel height) changes.
  useLayoutEffect(() => {
    const panel = panelRef.current
    if (!panel) return

    const place = () =>
      setPosition(
        placePopover(
          anchor,
          { width: panel.offsetWidth, height: panel.offsetHeight },
          { width: window.innerWidth, height: window.innerHeight },
          placement
        )
      )
    place()
    const observer = new ResizeObserver(place)
    observer.observe(panel)

    return () => observer.disconnect()
  }, [anchor, placement])

  // Focus the dialog once placed so Tab starts inside it.
  useLayoutEffect(() => {
    panelRef.current?.focus({ preventScroll: true })
  }, [])

  const title = recipe?.title ?? initialRecipe?.title ?? ''
  const subtitle = contextLabel ? `${title} · ${contextLabel}` : title
  const listName = activeHousehold?.name ?? t('addToList.personalList')

  return createPortal(
    <PopupSurface
      ref={panelRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-to-list-title"
      tabIndex={-1}
      style={{
        left: position?.left ?? 0,
        top: position?.top ?? 0,
        width: `min(${POPOVER_WIDTH}px, calc(100vw - ${VIEWPORT_MARGIN * 2}px))`,
        transformOrigin: position?.origin,
        visibility: position ? 'visible' : 'hidden',
      }}
      className="fixed z-[9999] box-border flex max-h-[calc(100dvh-16px)] flex-col gap-1.5 rounded-[18px] bg-surface-overlay p-3.5 font-sans shadow-menu-panel outline-none"
    >
      <PopoverHeader
        recipe={recipe}
        subtitle={subtitle}
        servings={servings}
        onServingsChange={setServingsOverride}
      />
      {DIVIDER}
      {error && !recipe ? (
        <p className="px-1 py-6 text-center text-sm text-ink-secondary">
          {t('preview.loadFailed')}
        </p>
      ) : isLoading && !recipe ? (
        <div
          className="flex flex-col gap-3 px-1 py-3"
          aria-busy="true"
          aria-label={t('common.loading')}
        >
          {[0, 1, 2, 3].map((index) => (
            <div
              key={index}
              className="h-4 animate-pulse rounded bg-control motion-reduce:animate-none"
            />
          ))}
        </div>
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
            {rows.map((row) => (
              <IngredientRow
                key={row.key}
                row={row}
                checked={isRowChecked(row, overrides)}
                onToggle={handleToggle}
              />
            ))}
          </div>
        </>
      )}
      <PopoverFooter
        listName={listName}
        count={selectedCount}
        pending={pending}
        onCancel={onClose}
        onAdd={handleAdd}
      />
    </PopupSurface>,
    document.body
  )
}

export default AddToListPopover
