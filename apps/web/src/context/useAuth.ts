import { createContext, useContext } from 'react'
import type { AuthUser } from '../api/auth'

export interface AuthContextValue {
  user: AuthUser | null
  loading: boolean
  loadError: boolean
  retryLoad: () => void
  signupEmail: string | null
  signupToken: string | null
  signupCodePending: boolean
  login: (email: string, password: string) => Promise<void>
  loginWithGoogle: (idToken: string) => Promise<void>
  requestSignupCode: (
    email: string,
    options?: { resend?: boolean }
  ) => Promise<{ codePending: boolean }>
  verifySignupCode: (
    email: string,
    code: string
  ) => Promise<'signed_in' | 'signup_required'>
  completeSignup: (nickname?: string) => Promise<void>
  clearPendingSignup: () => void
  logout: () => Promise<void>
  /** Revokes every session of the account, then ends this one like a normal logout. */
  logoutAll: () => Promise<void>
  /** Drops the local session without calling the server (e.g. after the account was deleted). */
  endLocalSession: () => void
  refreshUser: () => Promise<void>
}

export const AuthContext = createContext<AuthContextValue | null>(null)

export const useAuth = () => {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')

  return ctx
}
