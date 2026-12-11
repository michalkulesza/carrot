import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import ContextMenu from '../../../components/ContextMenu'
import { toAnchor } from '../../../components/ContextMenu/helpers'
import type {
  ContextMenuAnchor,
  ContextMenuEntry,
} from '../../../components/ContextMenu/types'
import BulkBarButton from './BulkBarButton'

const MOVE_ICON_PATH =
  'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20a6 6 0 0 1 12 0M16 5a3 3 0 0 1 0 6M21 20a6 6 0 0 0-4-5.6'

interface BulkMoveButtonProps {
  /** The "Move to" household list; the household choice opens above the button. */
  items: ContextMenuEntry[]
  disabled: boolean
}

const BulkMoveButton = ({ items, disabled }: BulkMoveButtonProps) => {
  const { t } = useTranslation()
  const [anchor, setAnchor] = useState<ContextMenuAnchor | null>(null)

  const handleClick = useCallback((e: React.MouseEvent<HTMLButtonElement>) => {
    const box = toAnchor(e.currentTarget.getBoundingClientRect())
    setAnchor((current) => (current ? null : box))
  }, [])
  const handleClose = useCallback(() => setAnchor(null), [])

  return (
    <>
      <BulkBarButton
        label={t('recipes.bulkMoveButton')}
        ariaLabel={t('recipes.moveToHouseholdMenu')}
        iconPath={MOVE_ICON_PATH}
        disabled={disabled}
        menuOpen={anchor !== null}
        onClick={handleClick}
      />
      {anchor && (
        <ContextMenu
          items={items}
          anchor={anchor}
          placement="above-start"
          ariaLabel={t('recipes.moveToHouseholdMenu')}
          onClose={handleClose}
        />
      )}
    </>
  )
}

export default BulkMoveButton
