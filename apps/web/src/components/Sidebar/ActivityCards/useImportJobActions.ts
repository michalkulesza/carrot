import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@heroui/react'
import { useApiClient } from '@carrot/shared/api/context'
import { isAiConsentRequiredError } from '@carrot/shared/api/errors'
import type { ImportJob } from '@carrot/shared/types'
import { useRouteNavigation } from '../../../routing/useRouteNavigation'
import type { ImportActions } from './ImportsCard'
import {
  closeImportStartError,
  showImportStartError,
} from './importStartErrorToast'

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

  const runAction = async (
    jobId: string,
    action: () => Promise<unknown>,
    onError?: (error: unknown) => void
  ) => {
    if (actionInProgress.current) return
    actionInProgress.current = true
    setActionJobId(jobId)
    try {
      await action()
    } catch (error) {
      // The import-job stream keeps the row available for another try.
      if (isAiConsentRequiredError(error))
        toast.danger(t('aiConsent.required'), { timeout: 5000 })
      else onError?.(error)
    } finally {
      actionInProgress.current = false
      setActionJobId(null)
    }
  }

  const startAgain = (
    jobId: string,
    start: (jobId: string) => Promise<unknown>
  ) =>
    void runAction(
      jobId,
      () => {
        closeImportStartError()

        return start(jobId)
      },
      (error) => showImportStartError(error, t)
    )

  const closeAttentionModal = () => setAttentionJob(null)
  const handleRetry = (jobId: string) => startAgain(jobId, onRetry)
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
    if (attentionJob) startAgain(attentionJob.id, onImportAnyway)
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
