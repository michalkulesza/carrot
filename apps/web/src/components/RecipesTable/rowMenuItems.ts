import type { TFunction } from 'i18next'
import type { ContextMenuEntry } from '../ContextMenu/types'

// Icon paths from the "App - Menu" design (24x24 stroke icons).
const VIEW_ICON =
  'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z'
const EDIT_ICON = 'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4'
const DELETE_ICON = 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13'

interface RowMenuHandlers {
  onView: () => void
  onEdit: () => void
  onDelete: () => void
}

export const buildRowMenuItems = (
  t: TFunction,
  { onView, onEdit, onDelete }: RowMenuHandlers
): ContextMenuEntry[] => [
  {
    id: 'view',
    label: t('common.view'),
    iconPath: VIEW_ICON,
    onSelect: onView,
  },
  {
    id: 'edit',
    label: t('common.edit'),
    iconPath: EDIT_ICON,
    onSelect: onEdit,
  },
  { id: 'separator-destructive', separator: true },
  {
    id: 'delete',
    label: t('common.delete'),
    iconPath: DELETE_ICON,
    destructive: true,
    onSelect: onDelete,
  },
]
