import * as Sentry from '@sentry/react'
import type { AnalyticsEvents } from '@carrot/shared/analytics'

export type BulkFailureAction = AnalyticsEvents['recipe_bulk_action']['action']

/** Bulk endpoints are all-or-nothing, so a failed request means none of the `total` recipes changed. */
export const reportBulkFailure = (
  bulkAction: BulkFailureAction,
  total: number
): void => {
  Sentry.captureMessage(`Bulk action failed: ${bulkAction}`, {
    level: 'warning',
    tags: { bulkAction },
    extra: { total },
  })
}
