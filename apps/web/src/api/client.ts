import * as Sentry from '@sentry/react'
import { createApiClient } from '@carrot/shared/api/client'
import { isTimeoutError } from '@carrot/shared/api/errors'
import { createErrorReporter } from '@carrot/shared/utils/errorReporter'
export type { RecipeSaveRequest } from '@carrot/shared/types'
export { UNITS } from '@carrot/shared/types'

let unauthorizedHandler: (() => void) | null = null

export const setUnauthorizedHandler = (handler: (() => void) | null): void => {
  unauthorizedHandler = handler
}

// Browser wording for a dropped connection: Chrome, Firefox and Safari respectively, plus aborted requests.
const EXPECTED_NETWORK_ERROR =
  /failed to fetch|networkerror when attempting to fetch resource|load failed|AbortError/i

const reportNetworkError = createErrorReporter({
  captureException: Sentry.captureException,
  addBreadcrumb: Sentry.addBreadcrumb,
  expectedNetworkPattern: EXPECTED_NETWORK_ERROR,
})

// A timeout is a real failure (slow or hung API), so it is never filtered as an expected network error.
const reportApiError = (error: unknown, context: string): void => {
  if (isTimeoutError(error)) {
    Sentry.captureException(error, {
      tags: { apiContext: context, timeout: 'true' },
    })

    return
  }
  reportNetworkError(error, context)
}

export const webClient = createApiClient({
  baseUrl: '',
  getAuthHeaders: () => ({}),
  credentials: 'include',
  reportError: reportApiError,
  onUnauthorized: () => unauthorizedHandler?.(),
})

export const {
  saveRecipe,
  updateRecipe,
  setRecipeEditLock,
  createPublicShare,
  revokePublicShare,
  fetchPublicRecipe,
  addPublicRecipeToLibrary,
  deleteRecipe,
  getAllergenRecheckStatus,
  fetchRecipe,
  listMyRecipes,
  setRecipeHouseholds,
  removeRecipeFromHousehold,
  toggleFavourite,
  importRecipes,
  uploadThumbnail,
  updatePreferences,
  updateHouseholdAllergens,
  createHousehold,
  updateHousehold,
  leaveHousehold,
  rotateInviteCode,
  listMembers,
  switchHousehold,
  inviteUser,
  acceptInvitation,
  declineInvitation,
  enqueueImportJob,
  updateNickname,
  requestEmailChange,
  confirmEmailChange,
  requestAccountCode,
  changePassword,
  disconnectGoogle,
  connectGoogle,
  deleteAccount,
  restartLiveEvents,
} = webClient

// Browsers can cancel the download if the object URL is revoked straight after the click.
const REVOKE_DELAY_MS = 1000

export async function exportRecipes(): Promise<void> {
  const blob = await webClient.exportRecipesCsv()
  const url = URL.createObjectURL(blob)

  const a = document.createElement('a')
  a.href = url
  a.download = 'recipes.csv'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), REVOKE_DELAY_MS)
}
