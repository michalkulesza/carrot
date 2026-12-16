import { useTranslation } from 'react-i18next'
import { FOCUS_RING } from '../../utils/focusRing'
import ContextMenuIcon from '../ContextMenu/ContextMenuIcon'

interface PopoverFooterProps {
  /** When given, shows "To: <name> list" beside the buttons. */
  listName?: string
  count: number
  pending: boolean
  onCancel: () => void
  onAdd: () => void
}

const BUTTON = `flex h-10 cursor-pointer items-center gap-2 rounded-xl text-sm font-[650] transition-colors motion-reduce:transition-none ${FOCUS_RING}`

const PopoverFooter = ({
  listName,
  count,
  pending,
  onCancel,
  onAdd,
}: PopoverFooterProps) => {
  const { t } = useTranslation()
  const disabled = pending || count === 0

  return (
    <div className="mt-1.5 flex items-center justify-end gap-2">
      {listName && (
        <span className="min-w-0 flex-1 truncate text-[12.5px] text-ink-tertiary">
          {t('addToList.to')}{' '}
          <b className="text-ink-body">
            {t('addToList.listName', { name: listName })}
          </b>
        </span>
      )}
      <button
        type="button"
        onClick={onCancel}
        className={`${BUTTON} bg-control px-3.5 text-ink hover:bg-control-hover`}
      >
        {t('common.cancel')}
      </button>
      <button
        type="button"
        onClick={() => {
          if (!disabled) onAdd()
        }}
        aria-disabled={disabled || undefined}
        aria-busy={pending}
        className={`${BUTTON} bg-action px-4 text-action-foreground hover:bg-action-hover aria-disabled:cursor-default aria-disabled:opacity-60 aria-disabled:hover:bg-action`}
      >
        <ContextMenuIcon
          path="M3 4h2l2.4 11h10.2L20 8H6.2M9 20h.01M17 20h.01"
          size={17}
        />
        {t('addToList.add', { count })}
      </button>
    </div>
  )
}

export default PopoverFooter
