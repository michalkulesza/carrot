import * as Sentry from '@sentry/react-native'
import { fetch as expoFetch } from 'expo/fetch'
import { createApiClient } from '@carrot/shared/api/client'
import type { RecipePublicShare } from '@carrot/shared/types'

let _token: string | null = null
let unauthorizedHandler: (() => void) | null = null

export const setToken = (token: string | null): void => {
  _token = token
}

export const getToken = (): string | null => _token

export const setUnauthorizedHandler = (handler: (() => void) | null): void => {
  unauthorizedHandler = handler
}

const baseUrl = process.env.EXPO_PUBLIC_API_URL ?? ''

const getAuthHeaders = (): Record<string, string> =>
  _token ? { Authorization: `Bearer ${_token}` } : {}

// Tells the API this build asks for AI consent, so a user who was never asked counts as not having agreed.
export const AI_CONSENT_HEADERS: Record<string, string> = { 'X-Carrot-AI-Consent': 'required' }

// Dropped connections, timeouts and cancelled requests are everyday mobile conditions, not bugs; AppContextLost is a
// request still in flight while the JS runtime reloads.
const EXPECTED_NETWORK_ERROR =
  /network connection was lost|request has been canceled|request timed out|could not connect|offline|network request failed|AppContextLost/i

const reportApiError = (error: unknown, context: string) => {
  const exception = error instanceof Error ? error : new Error(String(error))
  if (EXPECTED_NETWORK_ERROR.test(exception.message)) {
    Sentry.addBreadcrumb({ category: 'network', level: 'warning', message: exception.message, data: { apiContext: context } })
    return
  }

  Sentry.captureException(exception, { tags: { apiContext: context } })
}

export const mobileClient = createApiClient({
  baseUrl,
  getAuthHeaders,
  credentials: 'omit',
  defaultHeaders: AI_CONSENT_HEADERS,
  streamFetch: expoFetch,
  loginEndpoint: '/api/auth/jwt/login',
  logoutEndpoint: '/api/auth/jwt/logout',
  reportError: reportApiError,
  onUnauthorized: () => unauthorizedHandler?.(),
  isAuthenticated: () => _token !== null,
})

export const createMobilePublicShare = async (recipeId: string): Promise<RecipePublicShare> => {
  const apiUrl = process.env.EXPO_PUBLIC_PUBLIC_SHARE_API_URL ?? process.env.EXPO_PUBLIC_API_URL ?? ''
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 10_000)
  const requestUrl = `${apiUrl}/api/recipes/${recipeId}/public-share`

  let response: Response
  try {
    response = await fetch(requestUrl, {
      method: 'POST',
      headers: { ...AI_CONSENT_HEADERS, ...getAuthHeaders(), 'Content-Type': 'application/json' },
      body: '{}',
      signal: controller.signal,
    })
  } catch (error) {
    throw error
  } finally {
    clearTimeout(timeout)
  }

  if (!response.ok) {
    const body = await response.json().catch(() => ({})) as { detail?: unknown }
    throw new Error(typeof body.detail === 'string' ? body.detail : 'Failed to create public share link')
  }

  return response.json() as Promise<RecipePublicShare>
}

export const updateMyNickname = async (nickname: string): Promise<void> => {
  const response = await fetch(`${baseUrl}/api/users/me`, {
    method: 'PATCH',
    headers: { ...AI_CONSENT_HEADERS, ...getAuthHeaders(), 'Content-Type': 'application/json' },
    body: JSON.stringify({ nickname }),
  })

  if (!response.ok) throw new Error('Failed to update nickname')
}
