import * as Sentry from '@sentry/react'

export type BulkFailureAction =
  | 'delete'
  | 'move_household'
  | 'add_to_list'
  | 'plan'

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
