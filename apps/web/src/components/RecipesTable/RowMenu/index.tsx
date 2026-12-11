import { useTranslation } from 'react-i18next'
import ContextMenu, { CONTEXT_MENU_TRIGGER_ATTRIBUTE } from '../../ContextMenu'
import type {
  ContextMenuAnchor,
  ContextMenuEntry,
} from '../../ContextMenu/types'

interface RowMenuProps {
  items: ContextMenuEntry[]
  menu: { anchor: ContextMenuAnchor; key: number } | null
  onToggle: (e: React.MouseEvent<HTMLElement>) => void
  onClose: () => void
}

const TRIGGER_CLASS =
  'flex h-[30px] w-[30px] cursor-pointer items-center justify-center rounded-[9px] text-lg leading-none text-ink-secondary transition-colors motion-reduce:transition-none hover:bg-control hover:text-ink focus-visible:bg-control focus-visible:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action'

// The ··· button; the menu itself is the shared ContextMenu.
const RowMenu = ({ items, menu, onToggle, onClose }: RowMenuProps) => {
  const { t } = useTranslation()

  return (
    <>
      <button
        type="button"
        {...{ [CONTEXT_MENU_TRIGGER_ATTRIBUTE]: '' }}
        onClick={onToggle}
        aria-haspopup="menu"
        aria-expanded={menu !== null}
        aria-label={t('recipes.rowActions')}
        className={`${TRIGGER_CLASS} ${menu ? 'bg-control text-ink' : ''}`}
      >
        ⋯
      </button>
      {menu && (
        <ContextMenu
          key={menu.key}
          items={items}
          anchor={menu.anchor}
          ariaLabel={t('recipes.rowActions')}
          onClose={onClose}
        />
      )}
    </>
  )
}

export default RowMenu
