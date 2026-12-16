import { useTranslation } from 'react-i18next'
import { FOCUS_RING } from '../../../utils/focusRing'
import ContextMenu, { CONTEXT_MENU_TRIGGER_ATTRIBUTE } from '../../ContextMenu'
import type {
  ContextMenuAnchor,
  ContextMenuEntry,
} from '../../ContextMenu/types'

interface RowMenuProps {
  /** The recipe the menu belongs to; it makes the button's name unique among rows. */
  title: string
  items: ContextMenuEntry[]
  menu: { anchor: ContextMenuAnchor; key: number } | null
  onToggle: (e: React.MouseEvent<HTMLElement>) => void
  onClose: () => void
}

const TRIGGER_CLASS = `flex h-[30px] w-[30px] cursor-pointer items-center justify-center rounded-[9px] text-lg leading-none text-ink-secondary transition-colors motion-reduce:transition-none hover:bg-control hover:text-ink focus-visible:bg-control focus-visible:text-ink ${FOCUS_RING}`

// The ··· button; the menu itself is the shared ContextMenu.
const RowMenu = ({ title, items, menu, onToggle, onClose }: RowMenuProps) => {
  const { t } = useTranslation()
  const label = t('a11y.library.actionsFor', { title })

  return (
    <>
      <button
        type="button"
        {...{ [CONTEXT_MENU_TRIGGER_ATTRIBUTE]: '' }}
        onClick={onToggle}
        aria-haspopup="menu"
        aria-expanded={menu !== null}
        aria-label={label}
        className={`${TRIGGER_CLASS} ${menu ? 'bg-control text-ink' : ''}`}
      >
        <span aria-hidden="true">⋯</span>
      </button>
      {menu && (
        <ContextMenu
          key={menu.key}
          items={items}
          anchor={menu.anchor}
          ariaLabel={label}
          onClose={onClose}
        />
      )}
    </>
  )
}

export default RowMenu
