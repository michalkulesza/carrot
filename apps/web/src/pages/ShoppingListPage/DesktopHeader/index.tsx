import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import type { PresenceUser } from '@carrot/shared/types'
import MoreMenuButton from '../../../components/ContextMenu/MoreMenuButton'
import type { ContextMenuEntry } from '../../../components/ContextMenu/types'
import HeaderIconButton from '../../../components/HeaderIconButton'
import PresenceBar from '../PresenceBar'

interface DesktopHeaderProps {
  presence: PresenceUser[]
  currentUserId?: string
  doneCount: number
  total: number
  onPrint: () => void
  onClearDone: () => void
  onUncheckAll: () => void
  onClearAll: () => void
}

const ICON_PRINT =
  'M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 14h12v8H6z'
const ICON_CHECK = 'M5 12l5 5 9-10'
const ICON_UNDO = 'M3 7v6h6M3 13a9 9 0 1 0 3-7.7'
const ICON_TRASH = 'M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6'

const DesktopHeader = ({
  presence,
  currentUserId,
  doneCount,
  total,
  onPrint,
  onClearDone,
  onUncheckAll,
  onClearAll,
}: DesktopHeaderProps) => {
  const { t } = useTranslation()

  const items = useMemo<ContextMenuEntry[]>(
    () => [
      {
        id: 'clear-done',
        label: t('shoppingList.clearDone'),
        iconPath: ICON_CHECK,
        disabled: doneCount === 0,
        onSelect: onClearDone,
      },
      {
        id: 'uncheck-all',
        label: t('shoppingList.uncheckAll'),
        iconPath: ICON_UNDO,
        disabled: doneCount === 0,
        onSelect: onUncheckAll,
      },
      { id: 'separator', separator: true },
      {
        id: 'clear-all',
        label: t('shoppingList.clearAll'),
        iconPath: ICON_TRASH,
        destructive: true,
        disabled: total === 0,
        onSelect: onClearAll,
      },
    ],
    [t, doneCount, total, onClearDone, onUncheckAll, onClearAll]
  )

  return (
    <header className="flex flex-wrap items-center gap-2.5">
      <h1 className="text-[28px] font-extrabold tracking-[-0.03em] text-ink">
        {t('shoppingList.title')}
      </h1>
      <div className="flex-1" />
      <PresenceBar compact users={presence} currentUserId={currentUserId} />
      <HeaderIconButton
        iconPath={ICON_PRINT}
        label={t('shoppingList.print')}
        disabled={total === 0}
        onClick={onPrint}
      />
      <MoreMenuButton
        variant="header"
        label={t('shoppingList.moreOptions')}
        items={items}
      />
    </header>
  )
}

export default DesktopHeader
