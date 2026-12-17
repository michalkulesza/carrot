import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import PopupSurface from '../../PopupSurface'
import { anchoredStyle } from '../../../utils/anchoredPlacement'
import ContextMenuChoiceRow from './ContextMenuChoiceRow'
import ContextMenuItemRow from './ContextMenuItemRow'
import {
  placePanel,
  placeSubmenu,
  toAnchor,
  wrapIndex,
  type PanelPosition,
} from '../helpers'
import {
  isAction,
  isInlineChoice,
  isSectionTitle,
  isSeparator,
  type ContextMenuAction,
  type ContextMenuAnchor,
  type ContextMenuEntry,
  type ContextMenuPlacement,
} from '../types'

interface ContextMenuPanelProps {
  entries: ContextMenuEntry[]
  /** Root: the button or cursor point. Submenu: the row that opened it. */
  anchor: ContextMenuAnchor
  /** Present for submenus: the parent panel's box, used to cascade beside it. */
  parentPanel?: ContextMenuAnchor
  width: number
  placement?: ContextMenuPlacement
  ariaLabel?: string
  /** Move focus to the first row once placed (root menus, keyboard- or click-opened submenus). */
  focusFirst: boolean
  onSelect: (action: ContextMenuAction, row: ContextMenuAnchor) => void
  /** Submenus only: ArrowLeft closes this panel. */
  onCloseSelf?: () => void
}

interface OpenSubmenu {
  id: string
  row: ContextMenuAnchor
  panel: ContextMenuAnchor
  focusFirst: boolean
}

const PANEL_CLASS =
  'fixed z-popup box-border max-h-[calc(100dvh-16px)] overflow-y-auto rounded-control bg-linear-to-b from-panel-from to-panel-to p-1.5 text-left font-sans shadow-menu-panel backdrop-blur-xl backdrop-saturate-150 outline-none'

// One focus stop per inline choice (its selected option), so Up/Down skip the other options.
// Inline-choice options are menuitemradio buttons too (`data-option-id`) but stay out of the list.
const ENABLED_ITEMS =
  '[role="menuitem"]:not(:disabled), [role="menuitemradio"]:not(:disabled):not([data-option-id]), [role="menuitemcheckbox"]:not(:disabled), [data-choice-stop]'

const ContextMenuPanel = ({
  entries,
  anchor,
  parentPanel,
  width,
  placement,
  ariaLabel,
  focusFirst,
  onSelect,
  onCloseSelf,
}: ContextMenuPanelProps) => {
  const panelRef = useRef<HTMLDivElement>(null)
  const panelId = useId()
  const [position, setPosition] = useState<PanelPosition | null>(null)
  const [openSubmenu, setOpenSubmenu] = useState<OpenSubmenu | null>(null)

  useLayoutEffect(() => {
    const panel = panelRef.current
    if (!panel) return

    const size = { width: panel.offsetWidth, height: panel.offsetHeight }
    const viewport = { width: window.innerWidth, height: window.innerHeight }
    setPosition(
      parentPanel
        ? placeSubmenu(parentPanel, anchor, size, viewport)
        : placePanel(anchor, size, viewport, placement)
    )
  }, [anchor, parentPanel, placement, entries.length])

  const placed = position !== null
  useEffect(() => {
    if (!placed || !focusFirst) return

    const panel = panelRef.current
    // A choice menu opens on its current value, like a native select.
    const target =
      panel?.querySelector<HTMLElement>('[data-checked]:not(:disabled)') ??
      panel?.querySelector<HTMLElement>(ENABLED_ITEMS)
    target?.focus()
  }, [placed, focusFirst])

  const focusRow = useCallback((id: string) => {
    panelRef.current
      ?.querySelector<HTMLElement>(`[data-item-id="${CSS.escape(id)}"]`)
      ?.focus()
  }, [])

  const openSubmenuFor = useCallback(
    (action: ContextMenuAction, row: HTMLElement, focus: boolean) =>
      setOpenSubmenu((current) =>
        current?.id === action.id
          ? current
          : {
              id: action.id,
              row: toAnchor(row.getBoundingClientRect()),
              panel: toAnchor(
                panelRef.current?.getBoundingClientRect() ?? new DOMRect()
              ),
              focusFirst: focus,
            }
      ),
    []
  )

  const handleActivate = useCallback(
    (action: ContextMenuAction, row: HTMLElement) => {
      if (action.items) {
        openSubmenuFor(action, row, true)

        return
      }
      onSelect(action, toAnchor(row.getBoundingClientRect()))
    },
    [onSelect, openSubmenuFor]
  )

  const handleHover = useCallback(
    (action: ContextMenuAction, row: HTMLElement) => {
      if (action.disabled) return
      if (action.items) openSubmenuFor(action, row, false)
      else setOpenSubmenu(null)
    },
    [openSubmenuFor]
  )

  const handleCloseSubmenu = useCallback(() => {
    if (openSubmenu) focusRow(openSubmenu.id)
    setOpenSubmenu(null)
  }, [focusRow, openSubmenu])

  const handleKeyDown = useCallback(
    (e: KeyboardEvent<HTMLDivElement>) => {
      const items = Array.from(
        panelRef.current?.querySelectorAll<HTMLElement>(ENABLED_ITEMS) ?? []
      )
      const current = items.indexOf(document.activeElement as HTMLElement)
      const targets: Record<string, number> = {
        ArrowDown: wrapIndex(current, 1, items.length),
        ArrowUp: wrapIndex(current === -1 ? 0 : current, -1, items.length),
        Home: 0,
        End: items.length - 1,
      }

      if (e.key in targets) {
        e.preventDefault()
        e.stopPropagation()
        items[targets[e.key] ?? 0]?.focus()

        return
      }

      // Type-ahead: a letter jumps to the next row starting with it (long lists, e.g. units).
      if (e.key.length === 1 && /\S/.test(e.key) && !e.ctrlKey && !e.metaKey) {
        const letter = e.key.toLowerCase()
        const ordered = [
          ...items.slice(current + 1),
          ...items.slice(0, current + 1),
        ]
        const match = ordered.find((item) =>
          item.textContent?.trim().toLowerCase().startsWith(letter)
        )
        if (match) {
          e.preventDefault()
          e.stopPropagation()
          match.focus()
        }

        return
      }

      if (e.key === 'ArrowRight') {
        const id = items[current]?.dataset.itemId
        const action = entries.find(
          (entry): entry is ContextMenuAction =>
            isAction(entry) && entry.id === id && !!entry.items
        )
        if (!action) return

        e.preventDefault()
        e.stopPropagation()
        const anchor = items[current]
        if (!anchor) return
        openSubmenuFor(action, anchor, true)

        return
      }

      if (e.key === 'ArrowLeft' && onCloseSelf) {
        e.preventDefault()
        e.stopPropagation()
        onCloseSelf()
      }
    },
    [entries, onCloseSelf, openSubmenuFor]
  )

  const stop = useCallback((e: React.SyntheticEvent) => e.stopPropagation(), [])
  const handleContextMenu = useCallback((e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
  }, [])

  const submenuAction = openSubmenu
    ? entries.find(
        (entry): entry is ContextMenuAction =>
          isAction(entry) && entry.id === openSubmenu.id
      )
    : undefined

  // Each section title and the rows after it (up to the next separator or title) form a
  // labelled group, so assistive tech announces "Sort by, group".
  const groupedNodes: ReactNode[] = []
  let group: { key: string; titleId: string; children: ReactNode[] } | null =
    null
  const flushGroup = () => {
    if (!group) return
    groupedNodes.push(
      <div
        key={`group-${group.key}`}
        role="group"
        aria-labelledby={group.titleId}
      >
        {group.children}
      </div>
    )
    group = null
  }
  for (const entry of entries) {
    if (isSectionTitle(entry)) {
      flushGroup()
      const titleId = `${panelId}-${entry.id}`
      group = {
        key: entry.id,
        titleId,
        children: [
          <div
            key={entry.id}
            role="presentation"
            className="flex flex-col gap-0.5 px-2.5 py-1.5"
          >
            <span
              id={titleId}
              className="text-label font-extrabold uppercase tracking-caps text-ink-secondary"
            >
              {entry.sectionTitle}
            </span>
            {entry.message && (
              <span className="text-xs leading-[1.35] text-ink-secondary">
                {entry.message}
              </span>
            )}
          </div>,
        ],
      }
      continue
    }

    let node: ReactNode
    if (isSeparator(entry)) {
      flushGroup()
      node = (
        <div
          key={entry.id}
          role="separator"
          className="mx-2 my-1.25 h-px bg-overlay-hover"
        />
      )
    } else if (isInlineChoice(entry)) {
      node = <ContextMenuChoiceRow key={entry.id} choice={entry} />
    } else {
      node = (
        <ContextMenuItemRow
          key={entry.id}
          action={entry}
          expanded={openSubmenu?.id === entry.id}
          onActivate={handleActivate}
          onHover={handleHover}
        />
      )
    }
    if (group) group.children.push(node)
    else groupedNodes.push(node)
  }
  flushGroup()

  return (
    <>
      <PopupSurface
        ref={panelRef}
        role="menu"
        aria-label={ariaLabel}
        data-context-menu=""
        tabIndex={-1}
        style={{
          ...anchoredStyle(position),
          width,
        }}
        className={placed ? PANEL_CLASS : `invisible ${PANEL_CLASS}`}
        onKeyDown={handleKeyDown}
        onClick={stop}
        onDoubleClick={stop}
        onContextMenu={handleContextMenu}
      >
        {groupedNodes}
      </PopupSurface>
      {openSubmenu && submenuAction?.items && (
        // Sibling, not child: backdrop-filter would make the parent the containing block for `fixed`.
        <ContextMenuPanel
          entries={submenuAction.items}
          anchor={openSubmenu.row}
          parentPanel={openSubmenu.panel}
          width={width}
          ariaLabel={submenuAction.label}
          focusFirst={openSubmenu.focusFirst}
          onSelect={onSelect}
          onCloseSelf={handleCloseSubmenu}
        />
      )}
    </>
  )
}

export default ContextMenuPanel
