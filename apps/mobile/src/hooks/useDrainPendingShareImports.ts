import { useCallback, useEffect, useRef } from 'react'
import { AppState } from 'react-native'
import { useQueryClient } from '@tanstack/react-query'
import { ApiError, isAiConsentRequiredError } from '@carrot/shared/api/errors'
import { useAiConsent } from '@carrot/shared/hooks/useAiConsent'
import { useApiClient } from '@carrot/shared/api/context'
import type { CapturedHtmlPayload } from '@carrot/shared/types'
import { useAuth } from '../context/AuthContext'
import { requestAiConsentScreen } from '../lib/aiConsentScreen'
import { enqueueImport } from '../utils/enqueueImport'
import {
  claimPendingShareImports,
  readPendingShareImageBase64,
  readPendingShareImports,
  readPendingSharePageHtml,
  removePendingShareImports,
  type PendingShareImport,
} from '../utils/pendingShareImports'

const isPermanentFailure = (error: unknown): boolean =>
  error instanceof ApiError && error.status >= 400 && error.status < 500 && error.status !== 401 && error.status !== 429

const buildImportInput = async (item: PendingShareImport): Promise<Record<string, string> | null> => {
  if (item.kind === 'url') return item.url ? { url: item.url } : null
  if (item.kind === 'text') return item.text ? { text: item.text } : null

  const imageBase64 = await readPendingShareImageBase64(item)
  return imageBase64 ? { image_base64: imageBase64, mime_type: 'image/jpeg' } : null
}

const buildCapturedPage = async (item: PendingShareImport): Promise<CapturedHtmlPayload | undefined> => {
  const html = await readPendingSharePageHtml(item)
  return html && item.url ? { html, final_url: item.url } : undefined
}

export const useDrainPendingShareImports = () => {
  const api = useApiClient()
  const queryClient = useQueryClient()
  const { user } = useAuth()
  const { isLoaded: isAiConsentLoaded, consent, isSaving } = useAiConsent({ enabled: Boolean(user) })
  const drainingRef = useRef(false)
  const userId = user?.id
  // Queued shares wait for an explicit agreement. While preferences are loading the server decides: it refuses with a
  // 403 that leaves the share queued.
  // A just-given answer shows in the cache before the server stores it; draining then would get a 403.
  const canDrain = !isSaving && (!isAiConsentLoaded || consent === true)

  const drain = useCallback(async () => {
    if (drainingRef.current || !user) return

    drainingRef.current = true

    try {
      for (const item of readPendingShareImports()) {
        const input = await buildImportInput(item)
        if (!input) {
          removePendingShareImports([item.idempotencyKey])
          continue
        }

        const capturedPage = await buildCapturedPage(item)

        try {
          await enqueueImport(
            api,
            queryClient,
            item.kind,
            input,
            user,
            'share_extension',
            item.idempotencyKey,
            capturedPage,
          )
          removePendingShareImports([item.idempotencyKey])
        } catch (error) {
          if (isAiConsentRequiredError(error)) {
            // Keep every queued share and stop for now; the drain restarts when consent changes or the app returns to the foreground.
            requestAiConsentScreen()
            break
          }

          if (isPermanentFailure(error)) removePendingShareImports([item.idempotencyKey])
        }
      }
    } finally {
      drainingRef.current = false
    }
  }, [api, queryClient, user])

  // Even when nothing can be sent yet: shares left by someone who signed in before must not stay for this user.
  useEffect(() => {
    if (userId) claimPendingShareImports(userId)
  }, [userId])

  useEffect(() => {
    if (!userId || !canDrain) return

    void drain()

    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') void drain()
    })

    return () => subscription.remove()
  }, [userId, canDrain, drain])
}
