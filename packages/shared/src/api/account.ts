import type { AuthUser } from "../types";
import type { ApiCore } from "./core";
import { rateLimitErrorFromResponse } from "./errors";

export type AccountCodePurpose = "password_set" | "account_delete";

/** Re-authentication for sensitive actions: the current password, or the emailed code for accounts without one. */
export interface AccountReauth {
  currentPassword?: string;
  code?: string;
}

const jsonPost = (body: unknown): RequestInit => ({
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

export const createAccountApi = ({ apiFetch, throwOnError }: ApiCore) => {
  // Errors carry the server's machine-readable detail as their message (CURRENT_PASSWORD_INVALID,
  // ACCOUNT_CODE_INVALID, EMAIL_UNAVAILABLE, ...); 429 becomes a RateLimitError with Retry-After.
  const check = async (res: Response, fallback: string): Promise<void> => {
    if (res.status === 429) throw rateLimitErrorFromResponse(res);
    await throwOnError(res, fallback);
  };

  const updateNickname = async (nickname: string): Promise<AuthUser> => {
    const res = await apiFetch("/api/users/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nickname }),
    });
    await check(res, "Failed to update profile");
    return res.json() as Promise<AuthUser>;
  };

  const requestEmailChange = async (
    newEmail: string,
    currentPassword?: string,
  ): Promise<{ requiresCurrentEmailCode: boolean }> => {
    const res = await apiFetch(
      "/api/users/me/email/request",
      jsonPost({
        new_email: newEmail,
        current_password: currentPassword ?? null,
      }),
    );
    await check(res, "Failed to request email change");
    const data = (await res.json()) as {
      requires_current_email_code?: boolean;
    };
    return {
      requiresCurrentEmailCode: data.requires_current_email_code === true,
    };
  };

  const confirmEmailChange = async (
    newEmail: string,
    code: string,
    currentEmailCode?: string,
  ): Promise<AuthUser> => {
    const res = await apiFetch(
      "/api/users/me/email/confirm",
      jsonPost({
        new_email: newEmail,
        code,
        current_email_code: currentEmailCode ?? null,
      }),
    );
    await check(res, "Failed to change email");
    return res.json() as Promise<AuthUser>;
  };

  const requestAccountCode = async (
    purpose: AccountCodePurpose,
  ): Promise<void> => {
    const res = await apiFetch(
      "/api/users/me/action-code",
      jsonPost({ purpose }),
    );
    await check(res, "Failed to send code");
  };

  const changePassword = async (
    newPassword: string,
    reauth: AccountReauth,
  ): Promise<AuthUser> => {
    const res = await apiFetch(
      "/api/users/me/password",
      jsonPost({
        new_password: newPassword,
        current_password: reauth.currentPassword ?? null,
        code: reauth.code ?? null,
      }),
    );
    await check(res, "Failed to change password");
    return res.json() as Promise<AuthUser>;
  };

  const disconnectGoogle = async (): Promise<AuthUser> => {
    const res = await apiFetch("/api/users/me/google/disconnect", {
      method: "POST",
    });
    await check(res, "Failed to disconnect Google");
    return res.json() as Promise<AuthUser>;
  };

  const connectGoogle = async (idToken: string): Promise<AuthUser> => {
    const res = await apiFetch(
      "/api/users/me/google/connect",
      jsonPost({ id_token: idToken }),
    );
    await check(res, "Failed to connect Google");
    return res.json() as Promise<AuthUser>;
  };

  const deleteAccount = async (reauth?: AccountReauth): Promise<void> => {
    const hasBody =
      reauth?.currentPassword !== undefined || reauth?.code !== undefined;
    const res = await apiFetch("/api/users/me", {
      method: "DELETE",
      ...(hasBody
        ? {
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              current_password: reauth?.currentPassword ?? null,
              code: reauth?.code ?? null,
            }),
          }
        : {}),
    });
    await check(res, "Failed to delete account");
  };

  return {
    updateNickname,
    requestEmailChange,
    confirmEmailChange,
    requestAccountCode,
    changePassword,
    disconnectGoogle,
    connectGoogle,
    deleteAccount,
  };
};
