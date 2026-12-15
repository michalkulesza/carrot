import HeaderIconButton from '../../HeaderIconButton'
import ContextMenu, { CONTEXT_MENU_TRIGGER_ATTRIBUTE } from '..'
import ContextMenuIcon from '../ContextMenuIcon'
import type { ContextMenuEntry } from '../types'
import { useMenuTrigger } from '../useMenuTrigger'

const MORE_ICON_PATH = 'M12 12h.01M19 12h.01M5 12h.01'

interface MoreMenuButtonProps {
  label: string
  items: ContextMenuEntry[]
  /** `row`: small ghost button at the end of a row. `header`: the 42px ringed page-header button. */
  variant?: 'row' | 'header'
}

/** A ··· button that opens the shared context menu below it. */
const MoreMenuButton = ({
  label,
  items,
  variant = 'row',
}: MoreMenuButtonProps) => {
  const { anchor, isOpen, close, toggle, triggerProps } = useMenuTrigger()

  return (
    <>
      {variant === 'header' ? (
        <HeaderIconButton
          iconPath={MORE_ICON_PATH}
          label={label}
          expanded={isOpen}
          triggerProps={{ [CONTEXT_MENU_TRIGGER_ATTRIBUTE]: '' }}
          onClick={toggle}
        />
      ) : (
        <button
          type="button"
          aria-label={label}
          {...triggerProps}
          className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-[10px] text-ink-secondary transition-colors hover:bg-control hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-action motion-reduce:transition-none"
        >
          <ContextMenuIcon path={MORE_ICON_PATH} size={18} />
        </button>
      )}
      {anchor && (
        <ContextMenu
          items={items}
          anchor={anchor}
          ariaLabel={label}
          placement="below-end"
          onClose={close}
        />
      )}
    </>
  )
}

export default MoreMenuButton
