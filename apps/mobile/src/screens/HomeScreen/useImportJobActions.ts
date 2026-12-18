import { useCallback, useRef } from 'react'
import { Alert, Linking } from 'react-native'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import * as Haptics from 'expo-haptics'
import type { ImportJob } from '@carrot/shared/types'
import { safeHttpUrl } from '@carrot/shared/utils/safeHttpUrl'
import { isOptimisticJobId } from '@carrot/shared/utils/optimisticImportJob'
import { menuIcons, ROW_MENU, useContextMenu, type ContextMenuAnchor, type ContextMenuItem } from '../../components/ContextMenu'
import { deviceCaptureStore, useDeviceCaptureState } from '../../components/DeviceHtmlCapture/store'
import { useAiConsentGuard } from '../../hooks/useAiConsentGuard'
import { dismissPresentedByCollapseId } from '../../lib/presentedNotifications'
import { useAuth } from '../../context/AuthContext'
import { canShareFromSafari } from './BlockedImportSheet/helpers'
import { isDuplicateJob } from './helpers'
import { showImportStartError } from './importErrorAlert'

export interface ImportJobActions {
  retry: (jobId: string) => Promise<unknown>
  importAnyway: (jobId: string) => Promise<unknown>
  cancel: (jobId: string) => Promise<unknown>
  dismiss: (jobId: string) => Promise<unknown>
  onGoToRecipe: (recipeId: string) => void
  onContinueManually: (sourceUrl: string | null) => void
  onExplainBlocked: (job: ImportJob) => void
}

const getCardTitle = (job: ImportJob, capturingOnDevice: boolean, retryScheduled: boolean, t: TFunction) => {
  if (capturingOnDevice) return t('importJobs.capturingOnDevice')
  if (isDuplicateJob(job)) return t('importJobs.failure.duplicate_recipe')
  if (job.status === 'failed') return t(`importJobs.failure.${job.failure_code ?? 'unexpected'}`)
  if (job.status === 'running') return t('home.imports.importing')
  if (retryScheduled) return t('importJobs.takingLonger')
  return t('importJobs.pending')
}

const clearAfter = async (action: Promise<unknown>, jobId: string) => {
  await action
  void dismissPresentedByCollapseId(`import:${jobId}`)
}

export const useImportJobActions = (job: ImportJob, actions: ImportJobActions) => {
  const { t } = useTranslation()
  const { user } = useAuth()
  const { openMenu } = useContextMenu()
  const { ensureAiConsent } = useAiConsentGuard()
  const { capturingJobId } = useDeviceCaptureState()
  const actionInProgress = useRef(false)
  const sourceUrlOpening = useRef(false)
  const { retry, importAnyway, cancel, dismiss, onGoToRecipe, onContinueManually, onExplainBlocked } = actions

  const retryScheduled = job.status === 'pending' && job.retry_count > 0
  const capturingOnDevice = job.status === 'failed' && capturingJobId === job.id
  const isBlocked = canShareFromSafari(job, user?.id)
  const title = isBlocked ? t('importJobs.blocked.title') : getCardTitle(job, capturingOnDevice, retryScheduled, t)
  const canOpenSourceUrl = Boolean(safeHttpUrl(job.source_url))
  const isFailedCard = job.status === 'failed' && !capturingOnDevice
  const isDuplicate = isFailedCard && isDuplicateJob(job)
  const isOptimistic = isOptimisticJobId(job.id)

  const handleAction = useCallback(async (action: () => Promise<unknown>, onError?: (error: unknown) => void) => {
    if (actionInProgress.current) return
    actionInProgress.current = true
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
    try {
      await action()
    } catch (error) {
      // The existing import-job stream keeps the card available for a retry.
      onError?.(error)
    } finally {
      actionInProgress.current = false
    }
  }, [])

  const handleStartError = useCallback((error: unknown) => showImportStartError(error, t), [t])

  const handleRetry = useCallback(() => {
    if (!ensureAiConsent()) return Promise.resolve()

    deviceCaptureStore.reset(job.id)
    return handleAction(() => clearAfter(retry(job.id), job.id), handleStartError)
  }, [ensureAiConsent, handleAction, handleStartError, job.id, retry])

  const handleCancel = useCallback(
    () => handleAction(() => clearAfter(cancel(job.id), job.id)),
    [cancel, handleAction, job.id],
  )

  const handleDismiss = useCallback(
    () => handleAction(() => clearAfter(dismiss(job.id), job.id)),
    [dismiss, handleAction, job.id],
  )

  const handleImportAnyway = useCallback(() => {
    if (!ensureAiConsent()) return Promise.resolve()

    return handleAction(() => clearAfter(importAnyway(job.id), job.id), handleStartError)
  }, [ensureAiConsent, handleAction, handleStartError, importAnyway, job.id])

  const handleGoToRecipe = useCallback(() => {
    if (job.duplicate_recipe_id) onGoToRecipe(job.duplicate_recipe_id)
  }, [job.duplicate_recipe_id, onGoToRecipe])

  const handleContinueManually = useCallback(
    () => onContinueManually(job.source_url),
    [job.source_url, onContinueManually],
  )

  const handleOpenSourceUrl = useCallback(async () => {
    const sourceUrl = safeHttpUrl(job.source_url)
    if (!sourceUrl || sourceUrlOpening.current) return

    sourceUrlOpening.current = true
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
    try {
      await Linking.openURL(sourceUrl)
    } catch {
      Alert.alert(t('common.whoops'), t('common.somethingWentWrong'))
    } finally {
      sourceUrlOpening.current = false
    }
  }, [job.source_url, t])

  const showMenu = useCallback(
    (anchor: ContextMenuAnchor, items: ContextMenuItem[], message?: string) => {
      openMenu({ anchor, ...ROW_MENU, title, message, items })
    },
    [openMenu, title],
  )

  const handleDuplicateMenu = useCallback(
    (anchor: ContextMenuAnchor) => {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
      showMenu(
        anchor,
        [
          {
            key: 'importAnyway',
            label: t('importJobs.duplicate.importAnyway'),
            icon: menuIcons.plus,
            onPress: () => void handleImportAnyway(),
          },
          ...(job.duplicate_recipe_id
            ? [
                {
                  key: 'goToRecipe',
                  label: t('importJobs.duplicate.goToRecipe'),
                  icon: menuIcons.book,
                  onPress: handleGoToRecipe,
                },
              ]
            : []),
          {
            key: 'dontImport',
            label: t('importJobs.duplicate.dontImport'),
            icon: menuIcons.trash,
            destructive: true,
            onPress: () => void handleDismiss(),
          },
        ],
        t('importJobs.duplicate.message'),
      )
    },
    [handleDismiss, handleGoToRecipe, handleImportAnyway, job.duplicate_recipe_id, showMenu, t],
  )

  const handleFailedMenu = useCallback(
    (anchor: ContextMenuAnchor) => {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
      showMenu(
        anchor,
        [
          ...(canOpenSourceUrl
            ? [
                {
                  key: 'openAndPaste',
                  label: t('importJobs.openAndPaste'),
                  icon: menuIcons.clipboard,
                  onPress: handleContinueManually,
                },
              ]
            : []),
          {
            key: 'retry',
            label: t('importJobs.retry'),
            icon: menuIcons.refresh,
            onPress: () => void handleRetry(),
          },
          {
            key: 'cancelImport',
            label: t('importJobs.cancelImport'),
            icon: menuIcons.trash,
            destructive: true,
            onPress: () => void handleDismiss(),
          },
        ],
        canOpenSourceUrl ? t('importJobs.userActionRequired.body') : undefined,
      )
    },
    [canOpenSourceUrl, handleContinueManually, handleDismiss, handleRetry, showMenu, t],
  )

  const handlePendingMenu = useCallback(
    (anchor: ContextMenuAnchor) => {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
      showMenu(anchor, [
        ...(canOpenSourceUrl
          ? [
              {
                key: 'openLink',
                label: t('importJobs.openLink'),
                icon: menuIcons.link,
                onPress: () => void handleOpenSourceUrl(),
              },
            ]
          : []),
        ...(isOptimistic
          ? []
          : [
              {
                key: 'cancelImport',
                label: t('importJobs.cancelImport'),
                icon: menuIcons.trash,
                destructive: true,
                onPress: () => void handleCancel(),
              },
            ]),
      ])
    },
    [canOpenSourceUrl, handleCancel, handleOpenSourceUrl, isOptimistic, showMenu, t],
  )

  const handleExplainBlocked = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
    onExplainBlocked(job)
  }, [job, onExplainBlocked])

  const handleMenu = isFailedCard ? (isDuplicate ? handleDuplicateMenu : handleFailedMenu) : handlePendingMenu
  const hasMenu = isFailedCard || canOpenSourceUrl || !isOptimistic

  return {
    title,
    isFailedCard,
    isDuplicate,
    handleMenu: hasMenu ? handleMenu : undefined,
    handleExplainBlocked: isBlocked ? handleExplainBlocked : undefined,
  }
}
