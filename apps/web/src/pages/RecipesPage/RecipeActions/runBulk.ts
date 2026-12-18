import { toast } from '@heroui/react'
import {
  reportBulkFailure,
  type BulkFailureAction,
} from '../../../lib/reportBulkFailure'

interface RunBulkOptions {
  /** The work; throwing means it failed. */
  run: () => Promise<void>
  failureMessage: string | ((error: unknown) => string)
  failureTimeoutMs: number
  /** Set for bulk requests: reports the failure with the number of recipes affected. */
  report?: { action: BulkFailureAction; total: number }
}

/** Runs `run`; on failure reports it (bulk only) and shows the error toast. Resolves true on success. */
export const runBulk = async ({
  run,
  failureMessage,
  failureTimeoutMs,
  report,
}: RunBulkOptions): Promise<boolean> => {
  try {
    await run()

    return true
  } catch (error) {
    if (report) reportBulkFailure(report.action, report.total)
    toast.danger(
      typeof failureMessage === 'function'
        ? failureMessage(error)
        : failureMessage,
      { timeout: failureTimeoutMs }
    )

    return false
  }
}
