export class ApiError extends Error {
  status: number;
  code: string | null;
  editor: string | null;
  sameUser: boolean;
  /** Extra values from a structured error detail (e.g. `row`, `max`), used to fill translation placeholders. */
  params: Record<string, string | number> | null;

  constructor(
    message: string,
    status: number,
    code: string | null = null,
    editor: string | null = null,
    sameUser = false,
    params: Record<string, string | number> | null = null,
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.editor = editor;
    this.sameUser = sameUser;
    this.params = params;
  }
}

export type ConflictInfo =
  | { code: "recipe_locked"; editor: string; sameUser: boolean }
  | { code: "recipe_changed" };

export const getErrorStatus = (error: unknown): number | null =>
  error instanceof ApiError ? error.status : null;

export const getConflictInfo = (error: unknown): ConflictInfo | null => {
  if (!(error instanceof ApiError) || error.status !== 409) return null;
  if (error.code === "recipe_locked") {
    return {
      code: "recipe_locked",
      editor: error.editor ?? "",
      sameUser: error.sameUser,
    };
  }
  if (error.code === "recipe_changed") return { code: "recipe_changed" };
  return null;
};

/** 429 from a rate-limited endpoint; `retryAfterSeconds` comes from the Retry-After header. */
export class RateLimitError extends ApiError {
  retryAfterSeconds: number | null;

  constructor(retryAfterSeconds: number | null) {
    super("TOO_MANY_REQUESTS", 429, "TOO_MANY_REQUESTS");
    this.name = "RateLimitError";
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export const rateLimitErrorFromResponse = (res: Response): RateLimitError => {
  const seconds = Number(res.headers.get("Retry-After"));
  return new RateLimitError(Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : null);
};

/** i18n key + params for a friendly "too many attempts, try again in N" message, or null if `error` isn't a 429. */
export const getRateLimitMessage = (
  error: unknown,
): { key: string; params?: Record<string, number> } | null => {
  if (!(error instanceof RateLimitError)) return null;
  const seconds = error.retryAfterSeconds;
  if (seconds === null) return { key: "auth.rateLimited" };
  if (seconds < 60) return { key: "auth.rateLimitedSeconds", params: { count: seconds } };
  if (seconds < 60 * 60) return { key: "auth.rateLimitedMinutes", params: { count: Math.ceil(seconds / 60) } };
  return { key: "auth.rateLimitedHours", params: { count: Math.ceil(seconds / 3600) } };
};

export const AI_CONSENT_REQUIRED_DETAIL = "ai_consent_required";

/** 403 the API returns for a user-initiated AI request when the user has not agreed to AI features. */
export const isAiConsentRequiredError = (error: unknown): boolean =>
  error instanceof ApiError &&
  error.status === 403 &&
  (error.message === AI_CONSENT_REQUIRED_DETAIL ||
    error.code === AI_CONSENT_REQUIRED_DETAIL);

/** A request exceeded its time budget (distinct from a caller cancelling it, and from a dropped connection). */
export class TimeoutError extends Error {
  constructor(message = "The request took too long. Please try again.") {
    super(message);
    this.name = "TimeoutError";
  }
}

export const isTimeoutError = (error: unknown): error is TimeoutError =>
  error instanceof TimeoutError;

/** A chunked bulk request failed part-way: `succeeded` of `total` ids were already applied. */
export class PartialBulkError extends ApiError {
  succeeded: number;
  total: number;
  originalError: unknown;

  constructor(cause: unknown, succeeded: number, total: number) {
    const status = cause instanceof ApiError ? cause.status : 0;
    super(cause instanceof Error ? cause.message : "Bulk request failed", status);
    this.name = "PartialBulkError";
    this.succeeded = succeeded;
    this.total = total;
    this.originalError = cause;
  }
}

/** The request never got an HTTP response (offline, DNS/TLS failure, dropped connection). */
export class NetworkError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NetworkError";
  }
}

/** A failure worth retrying with the same request: no connection, a timeout or a server error. */
export const isTransientError = (error: unknown): boolean =>
  error instanceof NetworkError ||
  error instanceof TimeoutError ||
  (error instanceof ApiError && error.status >= 500);
