import { PartialBulkError } from '@carrot/shared/api/errors'
import type { TFunction } from 'i18next'

/** A large add is sent in batches, so it can fail after some items were saved; say how many. */
export const addToListErrorText = (
  error: unknown,
  t: TFunction,
  fallbackText: string
): string =>
  error instanceof PartialBulkError
    ? t('recipes.addToListPartial', {
        succeeded: error.succeeded,
        total: error.total,
      })
    : fallbackText
