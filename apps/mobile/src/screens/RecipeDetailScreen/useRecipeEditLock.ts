import { useCallback, useEffect, useMemo, useRef } from 'react'
import { Alert } from 'react-native'
import * as Sentry from '@sentry/react-native'
import type { TFunction } from 'i18next'
import type { ApiClient } from '@carrot/shared/api/client'
import { ApiError, getConflictInfo } from '@carrot/shared/api/errors'
import { acquireRecipeEditLock, MIN_EDIT_PENDING_MS } from '@carrot/shared/utils/recipeEditLock'
import { withMinimumDuration } from '@carrot/shared/utils/withMinimumDuration'

const KEEPALIVE_INTERVAL_MS = 5000
const EXPECTED_ERROR_STATUSES = new Set([404, 409])

export const reportUnexpectedError = (error: unknown, context: string) => {
  const isExpected = !(error instanceof ApiError) || EXPECTED_ERROR_STATUSES.has(error.status)
  if (isExpected) return
  Sentry.captureException(error, { tags: { apiContext: context } })
}

export const showRecipeLockedAlert = (t: TFunction, { editor, sameUser }: { editor: string; sameUser: boolean }) => {
  if (sameUser) {
    Alert.alert(t('recipes.editLockedOwnDeviceTitle'), t('recipes.editLockedOwnDeviceMessage'))
    return
  }
  Alert.alert(t('recipes.editLockedTitle', { name: editor }), t('recipes.editLockedMessage'))
}

export const showRecipeChangedAlert = (t: TFunction, onReload: () => void) => {
  Alert.alert(t('recipes.recipeChangedTitle'), t('recipes.recipeChangedMessage'), [
    { text: t('common.cancel'), style: 'cancel' },
    { text: t('recipes.reload'), style: 'destructive', onPress: onReload },
  ])
}

export const useRecipeEditLock = ({
  api,
  recipeId,
  editing,
  t,
}: {
  api: ApiClient
  recipeId: string
  editing: boolean
  t: TFunction
}) => {
  const expectedVersionRef = useRef<number | null>(null)
  const lockAlertShownRef = useRef(false)
  // While paused (app backgrounded) keepalives are skipped so the server lock can lapse on its TTL.
  const pausedRef = useRef(false)
  const editingRef = useRef(editing)
  editingRef.current = editing
  const mountedRef = useRef(true)

  const showLockedAlert = useCallback(
    (conflict: { editor: string; sameUser: boolean }) => showRecipeLockedAlert(t, conflict),
    [t],
  )

  // Edit was cancelled (or the screen unmounted) while a lock request was in flight; don't hold the lock until its TTL.
  const releaseIfEditEnded = useCallback(() => {
    if (editingRef.current && mountedRef.current) return
    void api.setRecipeEditLock(recipeId, 'stop').catch(() => undefined)
  }, [api, recipeId])

  const sendLockAction = useCallback(async (action: 'start' | 'keepalive'): Promise<boolean> => {
    try {
      await api.setRecipeEditLock(recipeId, action)

      releaseIfEditEnded()

      return true
    } catch (error) {
      const conflict = getConflictInfo(error)
      if (conflict?.code === 'recipe_locked') {
        if (!lockAlertShownRef.current) {
          lockAlertShownRef.current = true
          showLockedAlert(conflict)
        }
        return false
      }
      reportUnexpectedError(error, 'recipeEditLock')
      return true
    }
  }, [api, recipeId, showLockedAlert, releaseIfEditEnded])

  const acquire = useCallback(async (editVersion: number): Promise<boolean> => {
    expectedVersionRef.current = editVersion
    lockAlertShownRef.current = false

    const result = await withMinimumDuration(acquireRecipeEditLock(api, recipeId), MIN_EDIT_PENDING_MS)

    if (result.status === 'acquired') return true
    if (result.status === 'locked') {
      lockAlertShownRef.current = true
      showLockedAlert(result.conflict)
      return false
    }
    reportUnexpectedError(result.error, 'recipeEditLock')
    Alert.alert(t('recipes.editLockCheckFailedTitle'), t('recipes.editLockCheckFailedMessage'))
    return false
  }, [api, recipeId, showLockedAlert, t])

  const release = useCallback(() => {
    void api.setRecipeEditLock(recipeId, 'stop').catch(() => undefined)
  }, [api, recipeId])

  const pauseKeepalives = useCallback(() => {
    pausedRef.current = true
  }, [])

  const resumeKeepalives = useCallback(() => {
    pausedRef.current = false
  }, [])

  // Silently re-takes the lock after a background pause; the caller decides what a conflict means.
  const reacquire = useCallback(async (): Promise<
    { status: 'acquired' } | { status: 'locked'; conflict: { editor: string; sameUser: boolean } } | { status: 'failed' }
  > => {
    try {
      await api.setRecipeEditLock(recipeId, 'start')
      releaseIfEditEnded()
      return { status: 'acquired' }
    } catch (error) {
      const conflict = getConflictInfo(error)
      if (conflict?.code === 'recipe_locked') return { status: 'locked', conflict }
      reportUnexpectedError(error, 'recipeEditLock')
      return { status: 'failed' }
    }
  }, [api, recipeId, releaseIfEditEnded])

  useEffect(() => {
    if (!editing) return

    pausedRef.current = false
    const interval = setInterval(() => {
      if (!pausedRef.current) void sendLockAction('keepalive')
    }, KEEPALIVE_INTERVAL_MS)

    return () => clearInterval(interval)
  }, [editing, sendLockAction])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      if (editingRef.current) release()
    }
  }, [release])

  return useMemo(
    () => ({
      expectedVersionRef,
      acquire,
      release,
      pauseKeepalives,
      resumeKeepalives,
      reacquire,
      showLockedAlert,
      reportUnexpectedError,
    }),
    [acquire, release, pauseKeepalives, resumeKeepalives, reacquire, showLockedAlert],
  )
}
