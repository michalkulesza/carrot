import { useTranslation } from 'react-i18next'
import { X } from 'react-feather'
import type { ImportJob } from '@carrot/shared/types'
import {
  getImportJobMessageKey,
  importJobNeedsAttention,
} from '../../RecipesPage/helpers'
import { getSourceLabel } from '../../../components/Sidebar/ActivityCards/getSourceLabel'
import { importProgress } from '../helpers'
import { CARD, FOCUS_RING, HOVER_TRANSITION } from '../styles'
import ImportProgressBar from './ImportProgressBar'
import SourceBadge from './SourceBadge'

interface ImportCardProps {
  job: ImportJob
  actionPending: boolean
  onOpenAttention: (job: ImportJob) => void
  onRetry: (jobId: string) => void
  onDismiss: (jobId: string) => void
  onCancel: (jobId: string) => void
  onFinishManually: (sourceUrl: string | null) => void
}

const PILL = `h-7 rounded-badge px-3 text-xs font-bold disabled:cursor-default disabled:opacity-50 ${HOVER_TRANSITION} ${FOCUS_RING}`
const PRIMARY_PILL = `${PILL} bg-action-tint text-action-tint-ink hover:bg-action hover:text-action-foreground disabled:hover:bg-action-tint disabled:hover:text-action-tint-ink`
const NEUTRAL_PILL = `${PILL} bg-control text-ink hover:bg-control-hover disabled:hover:bg-control`

const ImportCard = ({
  job,
  actionPending,
  onOpenAttention,
  onRetry,
  onDismiss,
  onCancel,
  onFinishManually,
}: ImportCardProps) => {
  const { t } = useTranslation()
  const failed = job.status === 'failed'
  const needsAttention = importJobNeedsAttention(job)
  const title = getSourceLabel(job, t(`recipes.extractingFrom_${job.kind}`))
  const status = t(getImportJobMessageKey(job))
  const closeLabel = failed
    ? t('importJobs.remove')
    : t('importJobs.cancelImport')

  return (
    <li className={`flex min-w-0 flex-col gap-2 px-3 py-2.5 ${CARD}`}>
      <div className="flex items-center gap-2.5">
        <SourceBadge job={job} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-meta-lg font-bold text-ink" title={title}>
            {title}
          </p>
          <p
            className={`truncate text-xs ${failed ? 'text-danger-ink' : 'text-ink-secondary'}`}
            title={status}
          >
            {status}
          </p>
        </div>
        <button
          type="button"
          disabled={actionPending}
          onClick={() => (failed ? onDismiss(job.id) : onCancel(job.id))}
          aria-label={closeLabel}
          title={closeLabel}
          className={`flex size-7 shrink-0 items-center justify-center rounded-lg text-ink-secondary hover:bg-control hover:text-ink disabled:cursor-default disabled:opacity-50 disabled:hover:bg-transparent ${HOVER_TRANSITION} ${FOCUS_RING}`}
        >
          <X size={14} aria-hidden="true" />
        </button>
      </div>
      {!failed && (
        <ImportProgressBar value={importProgress(job)} label={status} />
      )}
      {needsAttention && (
        <div className="flex gap-2">
          <button
            type="button"
            disabled={actionPending}
            onClick={() => onOpenAttention(job)}
            className={PRIMARY_PILL}
          >
            {t('importJobs.userActionRequired.continue')}
          </button>
        </div>
      )}
      {failed && !needsAttention && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={actionPending}
            onClick={() => onRetry(job.id)}
            className={PRIMARY_PILL}
          >
            {t('importJobs.retry')}
          </button>
          <button
            type="button"
            disabled={actionPending}
            onClick={() => onFinishManually(job.source_url)}
            className={NEUTRAL_PILL}
          >
            {t('webHome.imports.finishMyself')}
          </button>
        </div>
      )}
    </li>
  )
}

export default ImportCard
