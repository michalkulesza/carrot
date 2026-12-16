import { useTranslation } from 'react-i18next'
import { Download } from 'react-feather'
import type { ImportJob } from '@carrot/shared/types'
import { importJobNeedsAttention } from '../../../pages/RecipesPage/helpers'
import ActivityCard from './ActivityCard'
import FoldedActivityButton from './FoldedActivityButton'
import ImportAttentionModals from './ImportAttentionModals'
import ImportRow from './ImportRow'
import { useImportBatch } from './useImportBatch'
import { useImportJobActions } from './useImportJobActions'

export interface ImportActions {
  jobs: ImportJob[]
  onRetry: (jobId: string) => Promise<unknown>
  onImportAnyway: (jobId: string) => Promise<unknown>
  onDismiss: (jobId: string) => Promise<unknown>
  onContinueManually: (sourceUrl: string | null) => void
}

interface ImportsCardProps extends ImportActions {
  folded: boolean
}

const ImportsCard = ({ folded, jobs, ...handlers }: ImportsCardProps) => {
  const { t } = useTranslation()
  const actions = useImportJobActions(handlers)
  const { total, done } = useImportBatch(jobs)

  if (jobs.length === 0) return null

  const summary = t('activity.importsProgress', { done, total })
  const firstAttention = jobs.find(importJobNeedsAttention)

  return (
    <>
      {folded ? (
        <FoldedActivityButton
          label={`${t('activity.imports')}: ${summary}`}
          count={jobs.length}
          Icon={Download}
          onClick={
            firstAttention
              ? () => actions.setAttentionJob(firstAttention)
              : undefined
          }
        />
      ) : (
        <ActivityCard title={t('activity.imports')} summary={summary}>
          <ul className="flex flex-col">
            {jobs.map((job) => (
              <ImportRow
                key={job.id}
                job={job}
                actionPending={actions.actionJobId === job.id}
                onOpenAttention={actions.setAttentionJob}
                onRetry={actions.handleRetry}
                onDismiss={actions.handleDismiss}
                onCancel={actions.handleCancel}
              />
            ))}
          </ul>
        </ActivityCard>
      )}
      <ImportAttentionModals actions={actions} />
    </>
  )
}

export default ImportsCard
