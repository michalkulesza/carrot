import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import MoreMenuButton from '../../components/ContextMenu/MoreMenuButton'
import type { ContextMenuEntry } from '../../components/ContextMenu/types'

interface HeaderMenuButtonProps {
  exportDisabled: boolean
  onExport: () => void
  onToday: () => void
}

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

  return (
    <MoreMenuButton
      variant="header"
      label={t('mealPlan.moreOptions')}
      items={items}
    />
  )
}

export default HeaderMenuButton
