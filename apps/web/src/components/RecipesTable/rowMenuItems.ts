import type { TFunction } from 'i18next'
import type {
  ContextMenuEntry,
  ContextMenuSelectContext,
} from '../ContextMenu/types'

// Icon paths from the "App - Menu" design (24x24 stroke icons).
const PLAN_ICON_PATH = 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4'
const LIST_ICON_PATH = 'M5 8h14l-1 12H6zM9 8V6a3 3 0 0 1 6 0v2'
const SELECT_ICON_PATH = 'M4 4h7v7H4zM13 13h7v7h-7zM14 6l2 2 4-4'
const EDIT_ICON_PATH = 'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4'
const DUPLICATE_ICON_PATH = 'M9 9h11v11H9zM5 15V4h11'
const MOVE_ICON_PATH =
  'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20a6 6 0 0 1 12 0M16 5a3 3 0 0 1 0 6M21 20a6 6 0 0 0-4-5.6'
const SHARE_ICON_PATH = 'M12 3v12M7 8l5-5 5 5M5 13v7h14v-7'
const DELETE_ICON_PATH = 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13'
const VIEW_ICON_PATH =
  'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z'

export interface RowMenuHandlers {
  onPlan: () => void
  /** Gets the chosen row's box so the popover opens where the menu was. */
  onAddToList: (context?: ContextMenuSelectContext) => void
  onSelect: () => void
  onEdit: () => void
  onDuplicate: () => void
  onShareLink: () => void
  onDelete: () => void
}

export interface RowMenuOptions {
  /** Submenu of the households to move to; empty hides the item (no other household). */
  moveToItems: ContextMenuEntry[]
}

/**
 * The M1 row menu: Add to meal plan, Add to shopping list, Select, —, Edit, Duplicate,
 * Move to household ›, Share link, —, Delete.
 * Prefer `useRecipeActions().buildMenuItems(recipe)`, which wires every handler.
 */
export const buildRecipeMenuItems = (
  t: TFunction,
  handlers: RowMenuHandlers,
  { moveToItems }: RowMenuOptions
): ContextMenuEntry[] => [
  {
    id: 'plan',
    label: t('recipes.addToMealPlan'),
    iconPath: PLAN_ICON_PATH,
    onSelect: handlers.onPlan,
  },
  {
    id: 'add-to-list',
    label: t('recipes.addToShoppingList'),
    iconPath: LIST_ICON_PATH,
    onSelect: handlers.onAddToList,
  },
  {
    id: 'select',
    label: t('recipes.select'),
    iconPath: SELECT_ICON_PATH,
    onSelect: handlers.onSelect,
  },
  { id: 'separator-edit', separator: true },
  {
    id: 'edit',
    label: t('common.edit'),
    iconPath: EDIT_ICON_PATH,
    onSelect: handlers.onEdit,
  },
  {
    id: 'duplicate',
    label: t('recipes.duplicateMenu'),
    iconPath: DUPLICATE_ICON_PATH,
    onSelect: handlers.onDuplicate,
  },
  ...(moveToItems.length > 0
    ? [
        {
          id: 'move-household',
          label: t('recipes.moveToHouseholdMenu'),
          iconPath: MOVE_ICON_PATH,
          items: moveToItems,
        },
      ]
    : []),
  {
    id: 'share-link',
    label: t('recipes.shareLink'),
    iconPath: SHARE_ICON_PATH,
    onSelect: handlers.onShareLink,
  },
  { id: 'separator-destructive', separator: true },
  {
    id: 'delete',
    label: t('common.delete'),
    iconPath: DELETE_ICON_PATH,
    destructive: true,
    onSelect: handlers.onDelete,
  },
]

interface BasicRowMenuHandlers {
  onView: () => void
  onEdit: () => void
  onDelete: () => void
}

/** The small View / Edit / Delete menu the phone-sized card keeps using. */
export const buildRowMenuItems = (
  t: TFunction,
  { onView, onEdit, onDelete }: BasicRowMenuHandlers
): ContextMenuEntry[] => [
  {
    id: 'view',
    label: t('common.view'),
    iconPath: VIEW_ICON_PATH,
    onSelect: onView,
  },
  {
    id: 'edit',
    label: t('common.edit'),
    iconPath: EDIT_ICON_PATH,
    onSelect: onEdit,
  },
  { id: 'separator-destructive', separator: true },
  {
    id: 'delete',
    label: t('common.delete'),
    iconPath: DELETE_ICON_PATH,
    destructive: true,
    onSelect: onDelete,
  },
]
