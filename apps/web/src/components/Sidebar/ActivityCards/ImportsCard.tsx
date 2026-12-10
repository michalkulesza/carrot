import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Download } from 'react-feather'
import { useApiClient } from '@carrot/shared/api/context'
import type { ImportJob } from '@carrot/shared/types'
import ImportDuplicateModal from '../../../pages/RecipesPage/ImportDuplicateModal'
import ImportManualActionModal from '../../../pages/RecipesPage/ImportManualActionModal'
import {
  importJobNeedsAttention,
  isDuplicateImportFailure,
} from '../../../pages/RecipesPage/helpers'
import { useRouteNavigation } from '../../../routing/RouteNavigationContext'
import ActivityCard from './ActivityCard'
import FoldedActivityButton from './FoldedActivityButton'
import ImportRow from './ImportRow'
import { useImportBatch } from './useImportBatch'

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

const ImportsCard = ({
  folded,
  jobs,
  onRetry,
  onImportAnyway,
  onDismiss,
  onContinueManually,
}: ImportsCardProps) => {
  const { t } = useTranslation()
  const api = useApiClient()
  const { openRecipe } = useRouteNavigation()
  const [actionJobId, setActionJobId] = useState<string | null>(null)
  const [attentionJob, setAttentionJob] = useState<ImportJob | null>(null)
  const actionInProgress = useRef(false)
  const { total, done } = useImportBatch(jobs)

  // One import action at a time; repeated clicks while one runs are ignored.
  const runAction = async (jobId: string, action: () => Promise<unknown>) => {
    if (actionInProgress.current) return
    actionInProgress.current = true
    setActionJobId(jobId)
    try {
      await action()
    } catch {
      // The import-job stream keeps the row available for another try.
    } finally {
      actionInProgress.current = false
      setActionJobId(null)
    }
  }

  const closeAttentionModal = () => setAttentionJob(null)
  const handleRetry = (jobId: string) =>
    void runAction(jobId, () => onRetry(jobId))
  const handleDismiss = (jobId: string) =>
    void runAction(jobId, () => onDismiss(jobId))
  const handleCancel = (jobId: string) =>
    void runAction(jobId, () => api.cancelImportJob(jobId))

  const handleRemoveJob = () => {
    if (attentionJob) handleDismiss(attentionJob.id)
    closeAttentionModal()
  }
  const handleManualContinue = () => {
    if (attentionJob) onContinueManually(attentionJob.source_url)
    closeAttentionModal()
  }
  const handleImportAnyway = () => {
    if (attentionJob)
      void runAction(attentionJob.id, () => onImportAnyway(attentionJob.id))
    closeAttentionModal()
  }
  const handleGoToRecipe = () => {
    if (attentionJob?.duplicate_recipe_id)
      openRecipe(attentionJob.duplicate_recipe_id)
    closeAttentionModal()
  }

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
            firstAttention ? () => setAttentionJob(firstAttention) : undefined
          }
        />
      ) : (
        <ActivityCard title={t('activity.imports')} summary={summary}>
          <ul className="flex flex-col">
            {jobs.map((job) => (
              <ImportRow
                key={job.id}
                job={job}
                actionPending={actionJobId === job.id}
                onOpenAttention={setAttentionJob}
                onRetry={handleRetry}
                onDismiss={handleDismiss}
                onCancel={handleCancel}
              />
            ))}
          </ul>
        </ActivityCard>
      )}
      <ImportManualActionModal
        isOpen={
          attentionJob !== null && !isDuplicateImportFailure(attentionJob)
        }
        onClose={closeAttentionModal}
        onRemove={handleRemoveJob}
        onContinue={handleManualContinue}
      />
      <ImportDuplicateModal
        isOpen={attentionJob !== null && isDuplicateImportFailure(attentionJob)}
        canGoToRecipe={Boolean(attentionJob?.duplicate_recipe_id)}
        onClose={closeAttentionModal}
        onDontImport={handleRemoveJob}
        onGoToRecipe={handleGoToRecipe}
        onImportAnyway={handleImportAnyway}
      />
    </>
  )
}

export default ImportsCard
