import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@heroui/react'
import { useApiClient } from '@carrot/shared/api/context'
import { isAiConsentRequiredError } from '@carrot/shared/api/errors'
import type { ImportJob } from '@carrot/shared/types'
import { useRouteNavigation } from '../../../routing/RouteNavigationContext'
import type { ImportActions } from './ImportsCard'

/**
 * Import job actions shared by the sidebar card and the Home page. Only one action runs at a time;
 * repeated clicks while one is running are ignored.
 */
export const useImportJobActions = ({
  onRetry,
  onImportAnyway,
  onDismiss,
  onContinueManually,
}: Omit<ImportActions, 'jobs'>) => {
  const { t } = useTranslation()
  const api = useApiClient()
  const { openRecipe } = useRouteNavigation()
  const [actionJobId, setActionJobId] = useState<string | null>(null)
  const [attentionJob, setAttentionJob] = useState<ImportJob | null>(null)
  const actionInProgress = useRef(false)

  const runAction = async (jobId: string, action: () => Promise<unknown>) => {
    if (actionInProgress.current) return
    actionInProgress.current = true
    setActionJobId(jobId)
    try {
      await action()
    } catch (error) {
      // The import-job stream keeps the row available for another try.
      if (isAiConsentRequiredError(error))
        toast.danger(t('aiConsent.required'), { timeout: 5000 })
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

  return {
    actionJobId,
    attentionJob,
    setAttentionJob,
    closeAttentionModal,
    handleRetry,
    handleDismiss,
    handleCancel,
    handleRemoveJob,
    handleManualContinue,
    handleImportAnyway,
    handleGoToRecipe,
  }
}

export type ImportJobActions = ReturnType<typeof useImportJobActions>
