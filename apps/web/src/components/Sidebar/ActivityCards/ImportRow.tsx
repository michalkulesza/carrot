import { useTranslation } from 'react-i18next'
import { AlertCircle, X } from 'react-feather'
import type { ImportJob } from '@carrot/shared/types'
import {
  getImportJobMessageKey,
  importJobNeedsAttention,
} from '../../../pages/RecipesPage/helpers'
import { FOCUS_RING, HOVER_WASH } from '../styles'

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
            className={`${TEXT_BUTTON} text-action-ink`}
            disabled={actionPending}
            onClick={() => onRetry(job.id)}
          >
            {t('importJobs.retry')}
          </button>
          <button
            type="button"
            className={`${TEXT_BUTTON} text-ink-secondary`}
            disabled={actionPending}
            onClick={() => onDismiss(job.id)}
          >
            {t('importJobs.remove')}
          </button>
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
