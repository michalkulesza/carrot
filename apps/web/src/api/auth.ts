import { webClient } from './client'

export type { AuthUser } from '@carrot/shared/types'

export const {
  logout,
  logoutAll,
  getMe,
  requestSignupCode,
  verifySignupCode,
  completeSignup,
} = webClient

export async function login(email: string, password: string): Promise<void> {
  await webClient.login(email, password)
}

export async function loginWithGoogle(
  idToken: string
): Promise<{ isNewUser: boolean }> {
  const { is_new_user } = await webClient.googleLogin(idToken)

  return { isNewUser: is_new_user === true }
}
