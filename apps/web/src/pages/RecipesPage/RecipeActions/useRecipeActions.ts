import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { analytics, type AnalyticsEvents } from '@carrot/shared/analytics'
import type { HouseholdOut, RecipeOut } from '@carrot/shared/types'
import { useHousehold } from '../../../context/HouseholdContext'
import { buildRecipeMenuItems } from '../../../components/RecipesTable/rowMenuItems'
import type { ContextMenuEntry } from '../../../components/ContextMenu/types'
import type { RecipeSelection } from '../useRecipeSelection'
import type { DuplicateRequest } from '../DuplicateRecipeDialog'
import type { ContextMenuAnchor } from '../../../components/ContextMenu/types'
import {
  centreAnchor,
  findRecipeAnchor,
} from '../DuplicateRecipeDialog/helpers'
import { getMoveTargets } from './helpers'
import { buildMoveTargetItems } from './moveTargetItems'
import { useAddRecipesToList } from './useAddRecipesToList'
import { useDeleteRecipes } from './useDeleteRecipes'
import { useHouseholdTransfer } from './useHouseholdTransfer'
import { useShareRecipeLink } from './useShareRecipeLink'
import { reportBulkFailure } from '../../../lib/reportBulkFailure'

interface PlanTarget {
  open: boolean
  recipeIds: string[]
  /** Chosen in the bulk bar, so the selection is cleared once planned. */
  bulk: boolean
}

interface AddToListRequest {
  recipe: RecipeOut
  anchor: ContextMenuAnchor
}

type MenuAction = AnalyticsEvents['recipe_menu_action']['action']
type BulkAction = AnalyticsEvents['recipe_bulk_action']['action']

interface UseRecipeActionsOptions {
  selection: RecipeSelection
  /** Recipes on screen; the bulk bar acts on the selected ones among them. */
  displayedRecipes: RecipeOut[]
  onEdit: (recipe: RecipeOut) => void
  onRecipeDeleted: (id: string) => void
}

/**
 * Everything the M1 row menu and the M2 bulk bar do. Call once per page; render
 * `<RecipeActionModals actions={...} />` somewhere on it. The list rows and grid cards only
 * need `buildMenuItems(recipe)`.
 */
export const useRecipeActions = ({
  selection,
  displayedRecipes,
  onEdit,
  onRecipeDeleted,
}: UseRecipeActionsOptions) => {
  const { t } = useTranslation()
  const { households, activeHouseholdId } = useHousehold()
  const [plan, setPlan] = useState<PlanTarget>({
    open: false,
    recipeIds: [],
    bulk: false,
  })

  const [duplicateRequest, setDuplicateRequest] =
    useState<DuplicateRequest | null>(null)

  const [addToListRequest, setAddToListRequest] =
    useState<AddToListRequest | null>(null)

  const { clear: clearSelection } = selection
  const shareLink = useShareRecipeLink()
  const { addRecipesToList, adding } = useAddRecipesToList()
  const transfer = useHouseholdTransfer(activeHouseholdId, clearSelection)
  const deletion = useDeleteRecipes(onRecipeDeleted, clearSelection)

  const moveTargets = useMemo(
    () => getMoveTargets(households, activeHouseholdId),
    [households, activeHouseholdId]
  )

  const selectedRecipes = useMemo(
    () => displayedRecipes.filter((r) => selection.selectedIds.has(r.id)),
    [displayedRecipes, selection.selectedIds]
  )

  const buildLatestMenuItems = useCallback(
    (recipe: RecipeOut): ContextMenuEntry[] => {
      const track = (action: MenuAction, run: () => void) => () => {
        analytics.track('recipe_menu_action', { action })
        run()
      }

      return buildRecipeMenuItems(
        t,
        {
          onPlan: track('plan', () =>
            setPlan({ open: true, recipeIds: [recipe.id], bulk: false })
          ),
          onAddToList: (context) => {
            analytics.track('recipe_menu_action', { action: 'add_to_list' })
            setAddToListRequest({
              recipe,
              // Where the menu item was, so the popover appears in its place.
              anchor:
                context?.anchor ??
                findRecipeAnchor(recipe.id) ??
                centreAnchor({
                  width: window.innerWidth,
                  height: window.innerHeight,
                }),
            })
          },
          onSelect: track('select', () => selection.start(recipe.id)),
          onEdit: track('edit', () => onEdit(recipe)),
          onDuplicate: track('duplicate', () =>
            setDuplicateRequest({
              recipe,
              anchor:
                findRecipeAnchor(recipe.id) ??
                centreAnchor({
                  width: window.innerWidth,
                  height: window.innerHeight,
                }),
            })
          ),
          onShareLink: track('share_link', () => void shareLink(recipe)),
          onDelete: track('delete', () => deletion.requestSingle(recipe)),
        },
        {
          moveToItems: buildMoveTargetItems(t, moveTargets, (target) => {
            analytics.track('recipe_menu_action', { action: 'move_household' })
            transfer.requestMove([recipe], target)
          }),
        }
      )
    },
    [t, selection, onEdit, transfer, shareLink, deletion, moveTargets]
  )

  // Stable identity so memoized rows don't re-render when the menu's inputs change; rows call it
  // only while their menu is open, by which point the ref holds the latest builder.
  const buildMenuItemsRef = useRef(buildLatestMenuItems)
  useEffect(() => {
    buildMenuItemsRef.current = buildLatestMenuItems
  }, [buildLatestMenuItems])
  const buildMenuItems = useCallback(
    (recipe: RecipeOut) => buildMenuItemsRef.current(recipe),
    []
  )

  const trackBulk = useCallback(
    (action: BulkAction) =>
      analytics.track('recipe_bulk_action', {
        action,
        count: selectedRecipes.length,
      }),
    [selectedRecipes.length]
  )

  const busy = adding || transfer.busy || deletion.deleting || plan.open

  const bulk = useMemo(
    () => ({
      count: selectedRecipes.length,
      total: displayedRecipes.length,
      busy,
      canMove: moveTargets.length > 0,
      moveItems: buildMoveTargetItems(
        t,
        moveTargets,
        (target: HouseholdOut) => {
          trackBulk('move_household')
          transfer.requestMove(selectedRecipes, target, true)
        }
      ),
      selectAll: () => selection.selectAll(displayedRecipes.map((r) => r.id)),
      clear: clearSelection,
      plan: () => {
        trackBulk('plan')
        setPlan({
          open: true,
          recipeIds: selectedRecipes.map((r) => r.id),
          bulk: true,
        })
      },
      addToList: async () => {
        trackBulk('add_to_list')
        if (await addRecipesToList(selectedRecipes, true)) clearSelection()
      },
      remove: () => {
        trackBulk('delete')
        deletion.requestBulk(selectedRecipes)
      },
    }),
    [
      selectedRecipes,
      displayedRecipes,
      busy,
      moveTargets,
      t,
      selection,
      clearSelection,
      trackBulk,
      addRecipesToList,
      transfer,
      deletion,
    ]
  )

  const closeDuplicate = useCallback(() => setDuplicateRequest(null), [])
  const closeAddToList = useCallback(() => setAddToListRequest(null), [])
  const closePlan = useCallback(
    () => setPlan((prev) => ({ ...prev, open: false })),
    []
  )
  const openPlan = useCallback(
    (recipe: RecipeOut) =>
      setPlan({ open: true, recipeIds: [recipe.id], bulk: false }),
    []
  )

  const handlePlanned = useCallback(() => {
    if (plan.bulk) clearSelection()
  }, [plan.bulk, clearSelection])

  const handlePlanFailed = useCallback(() => {
    if (plan.bulk) reportBulkFailure('plan', plan.recipeIds.length)
  }, [plan.bulk, plan.recipeIds.length])

  return {
    buildMenuItems,
    openPlan,
    requestDelete: deletion.requestSingle,
    bulk,
    modals: {
      plan,
      duplicateRequest,
      closeDuplicate,
      addToListRequest,
      closeAddToList,
      closePlan,
      onPlanned: handlePlanned,
      onPlanFailed: handlePlanFailed,
      transfer,
      deletion,
    },
  }
}

export type RecipeActions = ReturnType<typeof useRecipeActions>
