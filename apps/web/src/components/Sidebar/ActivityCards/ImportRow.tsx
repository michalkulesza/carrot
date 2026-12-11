import { useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AlertCircle, MoreHorizontal, X } from 'react-feather'
import type { ImportJob } from '@carrot/shared/types'
import {
  getImportJobMessageKey,
  importJobNeedsAttention,
} from '../../../pages/RecipesPage/helpers'
import ContextMenu, { CONTEXT_MENU_TRIGGER_ATTRIBUTE } from '../../ContextMenu'
import { toAnchor } from '../../ContextMenu/helpers'
import type {
  ContextMenuAnchor,
  ContextMenuEntry,
} from '../../ContextMenu/types'
import { FOCUS_RING, HOVER_WASH } from '../styles'

// Icon paths from the "App - Menu" design (24x24 stroke icons).
const RETRY_ICON_PATH = 'M20 11a8 8 0 1 0-2.3 5.7M20 5v6h-6'
const REMOVE_ICON_PATH = 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13'
const TRIGGER_PROPS = { [CONTEXT_MENU_TRIGGER_ATTRIBUTE]: '' }

interface ImportRowProps {
  job: ImportJob
  actionPending: boolean
  onOpenAttention: (job: ImportJob) => void
  onRetry: (jobId: string) => void
  onDismiss: (jobId: string) => void
  onCancel: (jobId: string) => void
}

const getSourceLabel = (job: ImportJob, fallback: string): string => {
  if (job.kind !== 'url' || !job.source_url) return fallback
  try {
    return new URL(job.source_url).hostname.replace(/^www\./, '')
  } catch {
    return fallback
  }
}

const TEXT_BUTTON = `rounded-md px-1.5 py-0.5 text-xs font-semibold ${HOVER_WASH} disabled:opacity-50 ${FOCUS_RING}`

const ImportRow = ({
  job,
  actionPending,
  onOpenAttention,
  onRetry,
  onDismiss,
  onCancel,
}: ImportRowProps) => {
  const { t } = useTranslation()
  const needsAttention = importJobNeedsAttention(job)
  const failed = job.status === 'failed'
  const message = t(getImportJobMessageKey(job))
  const source = getSourceLabel(job, t(`recipes.extractingFrom_${job.kind}`))
  const [menuAnchor, setMenuAnchor] = useState<ContextMenuAnchor | null>(null)

  const toggleMenu = useCallback((e: React.MouseEvent<HTMLButtonElement>) => {
    const anchor = toAnchor(e.currentTarget.getBoundingClientRect())
    setMenuAnchor((current) => (current ? null : anchor))
  }, [])
  const closeMenu = useCallback(() => setMenuAnchor(null), [])

  const menuItems = useMemo<ContextMenuEntry[]>(
    () => [
      {
        id: 'retry',
        label: t('importJobs.retry'),
        iconPath: RETRY_ICON_PATH,
        onSelect: () => onRetry(job.id),
      },
      { id: 'separator-remove', separator: true },
      {
        id: 'remove',
        label: t('importJobs.remove'),
        iconPath: REMOVE_ICON_PATH,
        destructive: true,
        onSelect: () => onDismiss(job.id),
      },
    ],
    [t, job.id, onRetry, onDismiss]
  )

  return (
    <li className="flex items-center gap-2 py-1.5">
      {failed ? (
        <AlertCircle
          size={16}
          aria-hidden="true"
          className="shrink-0 text-allergen-ink"
        />
      ) : (
        <span
          aria-hidden="true"
          className="size-3.5 shrink-0 animate-spin rounded-full border-2 border-action border-t-transparent motion-reduce:animate-none"
        />
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-ink">{message}</p>
        <p className="truncate text-xs text-ink-secondary">{source}</p>
      </div>
      {needsAttention ? (
        <button
          type="button"
          className={`${TEXT_BUTTON} text-action-ink`}
          disabled={actionPending}
          onClick={() => onOpenAttention(job)}
        >
          {t('importJobs.userActionRequired.continue')}
        </button>
      ) : failed ? (
        <>
          <button
            type="button"
            {...TRIGGER_PROPS}
            className={`rounded-md p-1 text-ink-secondary hover:text-ink ${HOVER_WASH} disabled:opacity-50 ${FOCUS_RING}`}
            disabled={actionPending}
            onClick={toggleMenu}
            aria-haspopup="menu"
            aria-expanded={menuAnchor !== null}
            aria-label={t('importJobs.moreActions')}
            title={t('importJobs.moreActions')}
          >
            <MoreHorizontal size={14} />
          </button>
          {menuAnchor && (
            <ContextMenu
              items={menuItems}
              anchor={menuAnchor}
              ariaLabel={t('importJobs.moreActions')}
              onClose={closeMenu}
            />
          )}
        </>
      ) : (
        <button
          type="button"
          className={`rounded-md p-1 text-ink-secondary hover:text-ink ${HOVER_WASH} disabled:opacity-50 ${FOCUS_RING}`}
          disabled={actionPending}
          onClick={() => onCancel(job.id)}
          aria-label={t('importJobs.cancelImport')}
          title={t('importJobs.cancelImport')}
        >
          <X size={14} />
        </button>
      )}
    </li>
  )
}

export default ImportRow
