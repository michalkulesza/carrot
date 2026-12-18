import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query'
import type { Mutation, Query } from '@tanstack/react-query'
import * as Sentry from '@sentry/react'
import { toast } from '@heroui/react'
import { ApiError, NetworkError, TimeoutError } from '@carrot/shared/api/errors'
import i18n from '../i18n'

const MAX_RETRIES = 2

declare module '@tanstack/react-query' {
  interface Register {
    mutationMeta: {
      /** Show a generic error toast when the mutation fails and has no `onError` of its own. */
      errorToast?: boolean
    }
  }
}

const isClientError = (error: unknown): boolean =>
  error instanceof ApiError && error.status >= 400 && error.status < 500

/** A 4xx (bad request, auth, not found, throttled) won't change on retry; network and 5xx failures might. */
const shouldRetry = (failureCount: number, error: unknown): boolean =>
  !isClientError(error) && failureCount < MAX_RETRIES

/**
 * Whether the error is a defect worth reporting. Network failures and timeouts are already reported
 * (and filtered) by the API layer, and 4xx responses are expected outcomes.
 */
const isReportableError = (error: unknown): boolean => {
  if (error instanceof ApiError) return error.status >= 500
  if (error instanceof NetworkError || error instanceof TimeoutError)
    return false
  if (
    error instanceof Error &&
    (error.name === 'AbortError' || error.name === 'CancelledError')
  )
    return false

  return true
}

const report = (error: unknown, tags: Record<string, string>): void => {
  if (!isReportableError(error)) return
  Sentry.captureException(error, { tags })
}

const onQueryError = (
  error: Error,
  query: Query<unknown, unknown, unknown>
): void => {
  report(error, {
    source: 'query',
    queryKey: JSON.stringify(query.queryKey).slice(0, 200),
  })
}

const onMutationError = (
  error: Error,
  _variables: unknown,
  _context: unknown,
  mutation: Mutation<unknown, unknown, unknown, unknown>
): void => {
  report(error, {
    source: 'mutation',
    mutationKey: JSON.stringify(mutation.options.mutationKey ?? null).slice(
      0,
      200
    ),
  })
  if (mutation.meta?.errorToast && !mutation.options.onError) {
    toast.danger(i18n.t('common.somethingWentWrong'), { timeout: 4000 })
  }
}

// These are kept fresh by the server-sent event stream, so refocusing the tab must not refetch.
const LIVE_QUERY_KEYS = [['recipes'], ['mealPlan'], ['shopping-list']]

export const createQueryClient = (): QueryClient => {
  const queryClient = new QueryClient({
    queryCache: new QueryCache({ onError: onQueryError }),
    mutationCache: new MutationCache({ onError: onMutationError }),
    defaultOptions: {
      queries: { staleTime: 30_000, retry: shouldRetry },
      // Offline writes fail fast instead of sitting paused with isPending=true.
      mutations: { networkMode: 'always' },
    },
  })
  for (const queryKey of LIVE_QUERY_KEYS) {
    queryClient.setQueryDefaults(queryKey, { refetchOnWindowFocus: false })
  }

  return queryClient
}
