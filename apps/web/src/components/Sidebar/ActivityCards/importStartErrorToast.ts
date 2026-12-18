import type { TFunction } from 'i18next'
import { toast } from '@heroui/react'
import { errorMessage } from '@carrot/shared/api/errorMessage'

const TOAST_TIMEOUT_MS = 5000

let openToastKey: string | null = null

/** Call when a new attempt starts, so the previous failure does not linger or stack with the next one. */
export const closeImportStartError = (): void => {
  if (!openToastKey) return

  toast.close(openToastKey)
  openToastKey = null
}

/** Says why a failed import could not be started again. */
export const showImportStartError = (error: unknown, t: TFunction): void => {
  closeImportStartError()
  openToastKey = toast.danger(
    errorMessage(error, t, 'importJobs.enqueueFailed'),
    { timeout: TOAST_TIMEOUT_MS }
  )
}
