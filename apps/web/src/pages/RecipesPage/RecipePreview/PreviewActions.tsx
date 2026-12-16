import { useTranslation } from 'react-i18next'
import { ADD_TO_LIST_TRIGGER_ATTRIBUTE } from '../../../components/AddToListPopover/usePopoverBehavior'
import { toAnchor } from '../../../components/ContextMenu/helpers'
import type { ContextMenuAnchor } from '../../../components/ContextMenu/types'

interface PreviewActionsProps {
  onPlan: () => void
  onAddToList: (anchor: ContextMenuAnchor) => void
  onCook: () => void
}

const BASE =
  'flex h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-control text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action disabled:cursor-default motion-reduce:transition-none'
const SECONDARY = `${BASE} border border-line bg-surface-raised text-ink hover:bg-control disabled:opacity-60 disabled:hover:bg-surface-raised`
const PRIMARY = `${BASE} bg-action text-action-foreground hover:bg-action-hover`

const iconProps = {
  width: 17,
  height: 17,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
  className: 'shrink-0',
}

const PreviewActions = ({
  onPlan,
  onAddToList,
  onCook,
}: PreviewActionsProps) => {
  const { t } = useTranslation()
  const handleAddToList = (e: React.MouseEvent<HTMLButtonElement>) =>
    onAddToList(toAnchor(e.currentTarget.getBoundingClientRect()))

  return (
    <div className="flex gap-2">
      <button type="button" onClick={onPlan} className={SECONDARY}>
        <svg {...iconProps} className="shrink-0 text-action">
          <path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4" />
        </svg>
        {t('preview.plan')}
      </button>
      <button
        type="button"
        onClick={handleAddToList}
        aria-haspopup="dialog"
        {...{ [ADD_TO_LIST_TRIGGER_ATTRIBUTE]: '' }}
        className={SECONDARY}
      >
        <svg {...iconProps} className="shrink-0 text-action">
          <path d="M3 4h2l2.4 11h10.2L20 8H6.2M9 20h.01M17 20h.01" />
        </svg>
        {t('preview.addToList')}
      </button>
      <button type="button" onClick={onCook} className={PRIMARY}>
        <svg {...iconProps}>
          <path d="M6 13h12v3a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4zM4 13h16M9 9c0-1.5 1-1.5 1-3M14 9c0-1.5 1-1.5 1-3" />
        </svg>
        {t('preview.cook')}
      </button>
    </div>
  )
}

export default PreviewActions
