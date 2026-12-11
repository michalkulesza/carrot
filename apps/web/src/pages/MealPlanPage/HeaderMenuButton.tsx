import { useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import ContextMenu, {
  CONTEXT_MENU_TRIGGER_ATTRIBUTE,
} from '../../components/ContextMenu'
import { toAnchor } from '../../components/ContextMenu/helpers'
import type {
  ContextMenuAnchor,
  ContextMenuEntry,
} from '../../components/ContextMenu/types'
import HeaderIconButton from './HeaderIconButton'

interface HeaderMenuButtonProps {
  exportDisabled: boolean
  onExport: () => void
  onToday: () => void
}

const ICON_MORE = 'M12 12h.01M19 12h.01M5 12h.01'
const ICON_DOWNLOAD = 'M12 3v12M7 10l5 5 5-5M5 21h14'
const ICON_CALENDAR =
  'M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z'

/** The ··· button: Export XLSX, Go to this week. */
const HeaderMenuButton = ({
  exportDisabled,
  onExport,
  onToday,
}: HeaderMenuButtonProps) => {
  const { t } = useTranslation()
  const [anchor, setAnchor] = useState<ContextMenuAnchor | null>(null)
  const close = useCallback(() => setAnchor(null), [])

  const items = useMemo<ContextMenuEntry[]>(
    () => [
      {
        id: 'export',
        label: t('mealPlan.exportXlsx'),
        iconPath: ICON_DOWNLOAD,
        disabled: exportDisabled,
        onSelect: onExport,
      },
      {
        id: 'today',
        label: t('mealPlan.goToThisWeek'),
        iconPath: ICON_CALENDAR,
        onSelect: onToday,
      },
    ],
    [t, exportDisabled, onExport, onToday]
  )

  const handleToggle = (event: React.MouseEvent<HTMLButtonElement>) => {
    const next = toAnchor(event.currentTarget.getBoundingClientRect())
    setAnchor((current) => (current ? null : next))
  }

  return (
    <>
      <HeaderIconButton
        iconPath={ICON_MORE}
        label={t('mealPlan.moreOptions')}
        expanded={anchor !== null}
        triggerProps={{ [CONTEXT_MENU_TRIGGER_ATTRIBUTE]: '' }}
        onClick={handleToggle}
      />
      {anchor && (
        <ContextMenu
          items={items}
          anchor={anchor}
          ariaLabel={t('mealPlan.moreOptions')}
          placement="below-end"
          onClose={close}
        />
      )}
    </>
  )
}

export default HeaderMenuButton
