import type {
  AuthUser,
} from "../types";
import type { ApiCore } from "./core";
import { ApiError, rateLimitErrorFromResponse } from "./errors";

export type VerifyEmailCodeResult =
  | { status: "signed_in"; accessToken: string }
  | { status: "signup_required"; token: string };

export interface AppleSignedIn {
  status: "signed_in";
  access_token: string;
  token_type: string;
  is_new_user?: boolean;
}

export interface AppleAccountChoice {
  status: "account_choice";
  pendingToken: string;
  email: string | null;
  canCreate: boolean;
}

export type AppleLoginResult = AppleSignedIn | AppleAccountChoice;

export const createAuthApi = (
  { baseUrl, credentials, loginEndpoint, logoutEndpoint, reportError, rawFetch, apiFetch, throwOnError }: ApiCore,
) => {
  const requestSignupCode = async (
    email: string,
    options?: { resend?: boolean; locale?: string },
  ): Promise<{ codePending: boolean }> => {
    const res = await rawFetch(
      `${baseUrl}/api/auth/request-signup-code`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          resend: options?.resend ?? false,
          locale: options?.locale,
        }),
        credentials,
      },
      "requestSignupCode",
    );
    if (!res.ok) await throwCodeFlowError(res);
    const data = (await res.json()) as { code_pending?: boolean };
    return { codePending: data.code_pending === true };
  };

  const verifySignupCode = async (
    email: string,
    code: string,
  ): Promise<VerifyEmailCodeResult> => {
    const res = await rawFetch(
      `${baseUrl}/api/auth/verify-signup-code`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, code }),
        credentials,
      },
      "verifySignupCode",
    );
    if (!res.ok) await throwCodeFlowError(res);
    // An email that already has an account is signed straight in once the code checks out.
    const data = (await res.json()) as {
      status?: "signed_in" | "signup_required";
      access_token?: string;
      token?: string;
    };
    if (data.status === "signed_in") {
      return { status: "signed_in", accessToken: data.access_token ?? "" };
    }
    return { status: "signup_required", token: data.token ?? "" };
  };

  const requestEmailCode = async (
    email: string,
    options?: { resend?: boolean; locale?: string },
  ): Promise<{ codePending: boolean }> => {
    const res = await rawFetch(
      `${baseUrl}/api/auth/request-email-code`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          resend: options?.resend ?? false,
          locale: options?.locale,
        }),
        credentials,
      },
      "requestEmailCode",
    );
    if (!res.ok) await throwCodeFlowError(res);
    const data = (await res.json()) as { code_pending?: boolean };
    return { codePending: data.code_pending === true };
  };

  const verifyEmailCode = async (
    email: string,
    code: string,
  ): Promise<VerifyEmailCodeResult> => {
    const res = await rawFetch(
      `${baseUrl}/api/auth/verify-email-code`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, code }),
        credentials,
      },
      "verifyEmailCode",
    );
    if (!res.ok) await throwCodeFlowError(res);
    const data = (await res.json()) as {
      status: "signed_in" | "signup_required";
      access_token?: string;
      token?: string;
    };
    if (data.status === "signed_in") {
      return { status: "signed_in", accessToken: data.access_token ?? "" };
    }
    return { status: "signup_required", token: data.token ?? "" };
  };

  const completeSignup = async (
    token: string,
    password?: string,
    nickname?: string,
  ): Promise<{ access_token: string; token_type: string }> => {
    const res = await rawFetch(
      `${baseUrl}/api/auth/complete-signup`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          password: password ?? null,
          nickname: nickname ?? null,
        }),
        credentials,
      },
      "completeSignup",
    );
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { detail?: unknown };
      throw new ApiError(parseAuthError(err.detail), res.status);
    }
    return res.json() as Promise<{ access_token: string; token_type: string }>;
  };

  const googleLogin = async (
    idToken: string,
  ): Promise<{ access_token: string; token_type: string; is_new_user?: boolean }> => {
    const res = await rawFetch(
      `${baseUrl}/api/auth/google`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id_token: idToken }),
        credentials,
      },
      "googleLogin",
    );
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { detail?: unknown };
      throw new ApiError(parseAuthError(err.detail), res.status);
    }
    return res.json() as Promise<{ access_token: string; token_type: string; is_new_user?: boolean }>;
  };

  const appleLogin = async (payload: {
    identity_token: string;
    nonce: string;
    authorization_code?: string | null;
    full_name?: string | null;
    confirm_new_account?: boolean;
  }): Promise<AppleLoginResult> => {
    const res = await rawFetch(
      `${baseUrl}/api/auth/apple`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        credentials,
      },
      "appleLogin",
    );
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { detail?: unknown };
      throw new ApiError(parseAuthError(err.detail), res.status);
    }
    const data = (await res.json()) as {
      status?: string;
      access_token: string;
      token_type: string;
      is_new_user?: boolean;
      pending_token?: string;
      email?: string | null;
      can_create?: boolean;
    };
    if (data.status === "account_choice") {
      return {
        status: "account_choice",
        pendingToken: data.pending_token ?? "",
        email: data.email ?? null,
        canCreate: data.can_create === true,
      };
    }
    // A response without a status comes from an API that doesn't know about account choice yet.
    return {
      status: "signed_in",
      access_token: data.access_token,
      token_type: data.token_type,
      is_new_user: data.is_new_user,
    };
  };

  const completeAppleSignup = async (
    pendingToken: string,
  ): Promise<{ access_token: string; token_type: string; is_new_user?: boolean }> => {
    const res = await rawFetch(
      `${baseUrl}/api/auth/apple/complete-signup`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pending_token: pendingToken }),
        credentials,
      },
      "completeAppleSignup",
    );
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { detail?: unknown };
      throw new ApiError(parseAuthError(err.detail), res.status);
    }
    return res.json() as Promise<{ access_token: string; token_type: string; is_new_user?: boolean }>;
  };

  // ── Auth ───────────────────────────────────────────────────────────────────

  const ERROR_MESSAGES: Record<string, string> = {
    LOGIN_BAD_CREDENTIALS: "Invalid email or password.",
  };

  const parseAuthError = (detail: unknown): string => {
    if (typeof detail === "string") return ERROR_MESSAGES[detail] ?? detail;
    return "Something went wrong.";
  };

  // Emailed-code endpoints are rate limited per IP/email: a 429 becomes a RateLimitError
  // carrying Retry-After so screens can say "try again in N".
  const throwCodeFlowError = async (res: Response): Promise<never> => {
    if (res.status === 429) throw rateLimitErrorFromResponse(res);
    const err = (await res.json().catch(() => ({}))) as { detail?: unknown };
    throw new ApiError(parseAuthError(err.detail), res.status);
  };

  const login = async (
    email: string,
    password: string,
  ): Promise<{ access_token: string; token_type: string } | null> => {
    const body = new URLSearchParams({ username: email, password });
    const res = await rawFetch(
      `${baseUrl}${loginEndpoint}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: body.toString(),
        credentials,
      },
      "login",
    );
    if (res.status === 429) throw rateLimitErrorFromResponse(res);
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { detail?: unknown };
      throw new ApiError(parseAuthError(data.detail), res.status);
    }
    const text = await res.text();
    if (!text) return null;
    try {
      return JSON.parse(text) as { access_token: string; token_type: string };
    } catch {
      return null;
    }
  };

  const logout = async (): Promise<void> => {
    // A network failure or 5xx means the server session may survive: surface it so
    // callers keep the user signed in. A 401 means the session is already gone.
    let res: Response;
    try {
      res = await apiFetch(logoutEndpoint, { method: "POST" });
    } catch (err) {
      reportError?.(err, "logout");
      throw err;
    }
    if (res.status >= 500) {
      const err = new Error(`Logout failed (${res.status})`);
      reportError?.(err, "logout");
      throw err;
    }
  };

  const logoutAll = async (): Promise<void> => {
    // Revokes every session of the account server-side. Like logout, a network failure or 5xx must
    // surface so the caller keeps the user signed in; a 401 means this session is already gone.
    let res: Response;
    try {
      res = await apiFetch("/api/auth/logout-all", { method: "POST" });
    } catch (err) {
      reportError?.(err, "logoutAll");
      throw err;
    }
    if (res.status >= 500) {
      const err = new Error(`Log out of all devices failed (${res.status})`);
      reportError?.(err, "logoutAll");
      throw err;
    }
  };

  const getMe = async (): Promise<AuthUser | null> => {
    const res = await apiFetch("/api/users/me");
    // Only a 401 means "not signed in"; a 5xx (deploy restart, gateway error) must not log the user out.
    if (res.status === 401) return null;
    await throwOnError(res, "Failed to load current user");
    return res.json() as Promise<AuthUser>;
  };

  // A 401 reaches onUnauthorized through apiFetch; any other failure throws and leaves the session alone.
  const renewSession = async (): Promise<string | null> => {
    const res = await apiFetch("/api/auth/renew-session", { method: "POST" });
    await throwOnError(res, "Failed to renew session");
    const data = (await res.json()) as { access_token?: string | null };

    return data.access_token ?? null;
  };

  return {
    requestSignupCode,
    verifySignupCode,
    requestEmailCode,
    verifyEmailCode,
    completeSignup,
    googleLogin,
    appleLogin,
    completeAppleSignup,
    login,
    logout,
    logoutAll,
    getMe,
    renewSession,
  };
};
