import { ApiError, NetworkError, TimeoutError, rateLimitErrorFromResponse } from "./errors";
import { createRandomId } from "../utils/randomId";

export interface StreamFetchInit {
  headers: Record<string, string>;
  credentials?: RequestCredentials;
  signal: AbortSignal;
}

export interface ApiClientConfig {
  baseUrl: string;
  getAuthHeaders: () => Record<string, string>;
  credentials?: RequestCredentials;
  /** Sent on every API request and event stream (not on the unauthenticated auth endpoints). */
  defaultHeaders?: Record<string, string>;
  loginEndpoint?: string;
  logoutEndpoint?: string;
  /** Fetch used for SSE. React Native's global fetch is XHR-based: it never exposes
   * `response.body` and only settles once the response ends, so an SSE stream silently
   * delivers nothing. Mobile must pass `fetch` from `expo/fetch`. */
  streamFetch?: (url: string, init: StreamFetchInit) => Promise<Response>;
  /** Called with the raw, unfiltered error when a request fails below the HTTP layer
   * (network/TLS/DNS failures) — wire this to Sentry or similar. The user only ever
   * sees the generic message thrown alongside it. */
  reportError?: (error: unknown, context: string) => void;
  onUnauthorized?: () => void;
  isAuthenticated?: () => boolean;
}

const GENERIC_NETWORK_ERROR =
  "Unable to connect to the server. Please check your connection and try again.";

/** iOS's own default is 60s per attempt, which — multiplied by React Query's
 * retries — leaves the app hanging for minutes on an unreachable API. */
const REQUEST_TIMEOUT_MS = 20_000;
/** A CSV of every recipe is parsed server-side before it responds. */
export const IMPORT_TIMEOUT_MS = 120_000;
/** Photo / thumbnail uploads over a slow mobile connection. */
export const UPLOAD_TIMEOUT_MS = 120_000;
/** Server-generated file downloads (recipes CSV, meal-plan XLSX). */
export const EXPORT_TIMEOUT_MS = 60_000;

interface ApiFetchInit extends RequestInit {
  timeoutMs?: number;
}

const CLIENT_ID_HEADER = "X-Carrot-Client-Id";

/** Scalar fields of a structured error detail that fill translation placeholders (`{{row}}`, `{{max}}`). */
const errorParams = (detail: object): Record<string, string | number> | null => {
  const params: Record<string, string | number> = {};
  for (const key of ["row", "column", "max"]) {
    const value = (detail as Record<string, unknown>)[key];
    if (typeof value === "string" || typeof value === "number") params[key] = value;
  }

  return Object.keys(params).length > 0 ? params : null;
};

export const createApiCore = (config: ApiClientConfig) => {
  const clientId = createRandomId();

  const {
    baseUrl,
    getAuthHeaders,
    credentials = "include",
    defaultHeaders = {},
    loginEndpoint = "/api/auth/cookie/login",
    logoutEndpoint = "/api/auth/cookie/logout",
    streamFetch = fetch,
    reportError,
    onUnauthorized,
    isAuthenticated,
  } = config;

  const rawFetch = async (
    url: string,
    init: RequestInit,
    context: string,
    timeoutMs: number = REQUEST_TIMEOUT_MS,
  ): Promise<Response> => {
    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);
    // AbortSignal.any isn't available on every runtime this client targets, so
    // chain the caller's signal onto ours by hand.
    const abortFromCaller = () => controller.abort();
    if (init.signal?.aborted) controller.abort();
    init.signal?.addEventListener("abort", abortFromCaller);

    try {
      return await fetch(url, { ...init, signal: controller.signal });
    } catch (err) {
      // A caller cancelling (React Query superseding a query, a debounced search
      // moving on) is not a failure: let the AbortError through untouched so it
      // reads as a cancellation rather than a network error, and keep it out of
      // the error reporter. A timeout is a real failure and falls through.
      if (init.signal?.aborted && !timedOut) throw err;

      if (timedOut) {
        const timeout = new TimeoutError();
        reportError?.(timeout, context);
        throw timeout;
      }

      reportError?.(err, context);
      throw new NetworkError(GENERIC_NETWORK_ERROR);
    } finally {
      clearTimeout(timer);
      init.signal?.removeEventListener("abort", abortFromCaller);
    }
  };

  // A late 401 for a session that has since been replaced must not sign out the current one.
  const reportUnauthorized = (sentHeaders: Record<string, string>) => {
    if (sentHeaders.Authorization === getAuthHeaders().Authorization) onUnauthorized?.();
  };

  const apiFetch = async (
    path: string,
    init: ApiFetchInit = {},
  ): Promise<Response> => {
    const { timeoutMs = REQUEST_TIMEOUT_MS, ...requestInit } = init;
    const authHeaders = getAuthHeaders();
    const response = await rawFetch(
      `${baseUrl}${path}`,
      {
        credentials,
        ...requestInit,
        headers: {
          ...defaultHeaders,
          ...authHeaders,
          [CLIENT_ID_HEADER]: clientId,
          ...(requestInit.headers as Record<string, string> | undefined),
        },
      },
      path,
      timeoutMs,
    );

    if (response.status === 401) reportUnauthorized(authHeaders);

    return response;
  };

  const apiStreamFetch = async (
    path: string,
    signal: AbortSignal,
    headers: Record<string, string> = {},
  ): Promise<Response> => {
    const authHeaders = getAuthHeaders();
    const response = await streamFetch(`${baseUrl}${path}`, {
      credentials,
      headers: {
        ...defaultHeaders,
        ...authHeaders,
        [CLIENT_ID_HEADER]: clientId,
        ...headers,
      },
      signal,
    });

    if (response.status === 401) reportUnauthorized(authHeaders);

    return response;
  };

  const throwOnError = async (
    res: Response,
    fallback: string,
  ): Promise<void> => {
    if (!res.ok) {
      // Throttled: surface Retry-After so callers can say when to try again.
      if (res.status === 429) throw rateLimitErrorFromResponse(res);
      const err = (await res.json().catch(() => ({}))) as { detail?: unknown };
      const detail = err.detail;
      // A string detail is the stable machine code (fastapi-users) or an English message; keep it as `code` too.
      if (typeof detail === "string") throw new ApiError(detail, res.status, detail);

      const structured =
        detail && typeof detail === "object"
          ? (detail as {
            code?: unknown;
            editor?: unknown;
            same_user?: unknown;
          })
          : {};
      throw new ApiError(
        fallback,
        res.status,
        typeof structured.code === "string" ? structured.code : null,
        typeof structured.editor === "string" ? structured.editor : null,
        structured.same_user === true,
        errorParams(structured),
      );
    }
  };

  return {
    baseUrl,
    credentials,
    loginEndpoint,
    logoutEndpoint,
    reportError,
    isAuthenticated,
    rawFetch,
    apiFetch,
    apiStreamFetch,
    throwOnError,
  };
};

export type ApiCore = ReturnType<typeof createApiCore>;
