import * as Sentry from '@sentry/react'
import { createApiClient } from '@carrot/shared/api/client'
import { createErrorReporter } from '@carrot/shared/utils/errorReporter'
export type {
  Unit,
  AllergenFlag,
  Ingredient,
  RecipeComponent,
  RecipeGroup,
  ImportMetadata,
  ImportStage,
  SaveComponent,
  RecipeSaveRequest,
  RecipeOut,
  PublicRecipeOut,
  RecipePublicShare,
  RecipeStats,
  MealPlanEntry,
  UserPreferences,
  HouseholdOut,
  MemberOut,
  InvitationOut,
} from '@carrot/shared/types'
export { UNITS } from '@carrot/shared/types'

let unauthorizedHandler: (() => void) | null = null

export const setUnauthorizedHandler = (handler: (() => void) | null): void => {
  unauthorizedHandler = handler
}

// Browser wording for a dropped connection: Chrome, Firefox and Safari respectively, plus aborted requests.
const EXPECTED_NETWORK_ERROR =
  /failed to fetch|networkerror when attempting to fetch resource|load failed|AbortError/i

const reportApiError = createErrorReporter({
  captureException: Sentry.captureException,
  addBreadcrumb: Sentry.addBreadcrumb,
  expectedNetworkPattern: EXPECTED_NETWORK_ERROR,
})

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
  dismissRecipeIssue,
  fetchRecipeSourceEvidence,
  createPublicShare,
  revokePublicShare,
  fetchPublicRecipe,
  addPublicRecipeToLibrary,
  deleteRecipe,
  fetchStats,
  getAllergenRecheckStatus,
  listRecipes,
  fetchRecipe,
  listMyRecipes,
  setRecipeHouseholds,
  removeRecipeFromHousehold,
  toggleFavourite,
  importRecipes,
  uploadThumbnail,
  listMealPlan,
  getPreferences,
  updatePreferences,
  updateHouseholdAllergens,
  createHousehold,
  listHouseholds,
  updateHousehold,
  leaveHousehold,
  joinHouseholdByCode,
  rotateInviteCode,
  listMembers,
  removeMember,
  promoteMember,
  demoteMember,
  switchHousehold,
  inviteUser,
  listInvitations,
  acceptInvitation,
  declineInvitation,
  enqueueImportJob,
  retryImportJob,
  cancelImportJob,
  dismissImportJob,
  updateNickname,
  requestEmailChange,
  confirmEmailChange,
  requestAccountCode,
  changePassword,
  disconnectGoogle,
  connectGoogle,
  deleteAccount,
} = webClient

export async function exportRecipes(): Promise<void> {
  const res = await fetch('/api/recipes/export', { credentials: 'include' })
  if (!res.ok) throw new Error('Export failed')

  const blob = await res.blob()
  const url = URL.createObjectURL(blob)

  const a = document.createElement('a')
  a.href = url
  a.download = 'recipes.csv'
  a.click()
  URL.revokeObjectURL(url)
}
