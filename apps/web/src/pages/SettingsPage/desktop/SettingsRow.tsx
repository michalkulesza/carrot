import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import ContextMenuIcon from '../../../components/ContextMenu/ContextMenuIcon'
import { colorTileStyle } from '../../../utils/readableColor'
import { ICON_CHEVRON } from './icons'

type RowTone = 'default' | 'danger'

interface SettingsRowProps {
  /** Path data for the 34px icon tile. */
  iconPath?: string
  /** Custom tile content (household initials) in place of the icon. */
  tile?: ReactNode
  /** Background colour for a custom tile. */
  tileColor?: string
  title: ReactNode
  sub?: ReactNode
  tone?: RowTone
  /** Right-side controls (buttons, toggle, select). */
  trailing?: ReactNode
  /** Makes the whole row a link with a chevron. */
  to?: string
  /** Makes the whole row a button with a chevron. */
  onClick?: () => void
  /** Open link in a new tab (external). */
  href?: string
}

const TILE_CLASSES: Record<RowTone, string> = {
  default: 'bg-control text-ink-secondary',
  danger: 'bg-danger-tint text-danger-ink',
}

const TITLE_CLASSES: Record<RowTone, string> = {
  default: 'text-ink',
  danger: 'text-danger-ink',
}

const ROW_BASE = 'flex w-full items-center gap-3 px-4.5 py-3.5 text-left'
const ROW_INTERACTIVE =
  'cursor-pointer transition-colors hover:bg-control/60 focus-visible:bg-control/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-action motion-reduce:transition-none'

/** One row of a settings card: icon tile, title with optional sub-line, and a control or chevron on the right. */
const SettingsRow = ({
  iconPath,
  tile,
  tileColor,
  title,
  sub,
  tone = 'default',
  trailing,
  to,
  onClick,
  href,
}: SettingsRowProps) => {
  const { t } = useTranslation()
  const content = (
    <>
      <span
        className={`flex size-8.5 shrink-0 items-center justify-center rounded-field text-xs font-extrabold ${tileColor ? '' : TILE_CLASSES[tone]}`}
        style={tileColor ? colorTileStyle(tileColor) : undefined}
        aria-hidden="true"
      >
        {tile ?? (iconPath && <ContextMenuIcon path={iconPath} size={17} />)}
      </span>
      <span className="min-w-0 flex-1">
        <span
          className={`block truncate text-body-sm-lg font-semibold ${TITLE_CLASSES[tone]}`}
        >
          {title}
        </span>
        {sub && (
          <span className="mt-0.5 block text-caption-lg leading-snug text-ink-tertiary">
            {sub}
          </span>
        )}
      </span>
      {trailing}
      {href && <span className="sr-only">{t('a11y.opensInNewTab')}</span>}
      {(to || onClick || href) && (
        <ContextMenuIcon
          path={ICON_CHEVRON}
          size={16}
          className="text-ink-placeholder"
        />
      )}
    </>
  )

  if (to)
    return (
      <Link to={to} className={`${ROW_BASE} ${ROW_INTERACTIVE}`}>
        {content}
      </Link>
    )
  if (href)
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className={`${ROW_BASE} ${ROW_INTERACTIVE}`}
      >
        {content}
      </a>
    )
  if (onClick)
    return (
      <button
        type="button"
        onClick={onClick}
        className={`${ROW_BASE} ${ROW_INTERACTIVE}`}
      >
        {content}
      </button>
    )

  return <div className={ROW_BASE}>{content}</div>
}

export default SettingsRow
