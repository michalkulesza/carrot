import type {
  RecipeSaveRequest,
  RecipeOut,
  RecipeStats,
  AllergenRecheckStatus,
  SubstituteRequest,
  MealPlanEntry,
  MealPlanItemInput,
  UserPreferences,
  HouseholdOut,
  MemberOut,
  InvitationOut,
  ImportJobEnqueue,
  ImportJobOut,
  ImportJob,
  CapturedHtmlPayload,
  ImportJobsSnapshot,
  LinkedRecipeImportResult,
  AuthUser,
  ShoppingListItem,
  PresenceUser,
  PublicRecipeOut,
  RecipeSourceEvidence,
  RecipePublicShare,
  ShoppingListItemInput,
  ShoppingCategoryOrders,
  CookCounts,
  RecipePlannedDays,
} from "../types";
import { ApiError } from "./errors";
import { createRandomId } from "../utils/randomId";
import { createLiveEventHub, type LiveEvent } from "../utils/liveEventHub";

export type VerifyEmailCodeResult =
  | { status: "signed_in"; accessToken: string }
  | { status: "signup_required"; token: string };

export interface StreamFetchInit {
  headers: Record<string, string>;
  credentials?: RequestCredentials;
  signal: AbortSignal;
}

export interface ApiClientConfig {
  baseUrl: string;
  getAuthHeaders: () => Record<string, string>;
  credentials?: RequestCredentials;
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
/** The server heartbeats every 15 s, so silence this long means a half-open connection. */
const STREAM_IDLE_TIMEOUT_MS = 35_000;
/** A CSV of every recipe is parsed server-side before it responds. */
const IMPORT_TIMEOUT_MS = 120_000;

interface ApiFetchInit extends RequestInit {
  timeoutMs?: number;
}

const CLIENT_ID_HEADER = "X-Carrot-Client-Id";

export const createApiClient = (config: ApiClientConfig) => {
  const clientId = createRandomId();

  const {
    baseUrl,
    getAuthHeaders,
    credentials = "include",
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
    init.signal?.addEventListener("abort", abortFromCaller);

    try {
      return await fetch(url, { ...init, signal: controller.signal });
    } catch (err) {
      // A caller cancelling (React Query superseding a query, a debounced search
      // moving on) is not a failure: let the AbortError through untouched so it
      // reads as a cancellation rather than a network error, and keep it out of
      // the error reporter. A timeout is a real failure and falls through.
      if (init.signal?.aborted && !timedOut) throw err;

      reportError?.(err, context);
      throw new Error(GENERIC_NETWORK_ERROR);
    } finally {
      clearTimeout(timer);
      init.signal?.removeEventListener("abort", abortFromCaller);
    }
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
          ...authHeaders,
          [CLIENT_ID_HEADER]: clientId,
          ...(requestInit.headers as Record<string, string> | undefined),
        },
      },
      path,
      timeoutMs,
    );

    if (response.status === 401) onUnauthorized?.();

    return response;
  };

  const apiStreamFetch = async (
    path: string,
    signal: AbortSignal,
    headers: Record<string, string> = {},
  ): Promise<Response> => {
    const response = await streamFetch(`${baseUrl}${path}`, {
      credentials,
      headers: {
        ...getAuthHeaders(),
        [CLIENT_ID_HEADER]: clientId,
        ...headers,
      },
      signal,
    });

    if (response.status === 401) onUnauthorized?.();

    return response;
  };

  const throwOnError = async (
    res: Response,
    fallback: string,
  ): Promise<void> => {
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { detail?: unknown };
      const detail = err.detail;
      if (typeof detail === "string") throw new ApiError(detail, res.status);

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
      );
    }
  };

  // ── Recipes ────────────────────────────────────────────────────────────────

  const saveRecipe = async (data: RecipeSaveRequest): Promise<RecipeOut> => {
    const res = await apiFetch("/api/recipes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    await throwOnError(res, "Failed to save recipe");
    return res.json() as Promise<RecipeOut>;
  };

  const updateRecipe = async (
    id: string,
    data: RecipeSaveRequest,
  ): Promise<RecipeOut> => {
    const res = await apiFetch(`/api/recipes/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    await throwOnError(res, "Failed to update recipe");
    return res.json() as Promise<RecipeOut>;
  };

  const setRecipeEditLock = async (
    id: string,
    action: "start" | "keepalive" | "stop",
    options: { keepalive?: boolean } = {},
  ): Promise<void> => {
    // React Native's fetch drops the body when `keepalive` is present at all, so only web's pagehide sets it.
    const keepaliveInit = options.keepalive ? { keepalive: true } : {};
    const res = await apiFetch(`/api/recipes/${encodeURIComponent(id)}/edit-lock`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
      ...keepaliveInit,
    });
    await throwOnError(res, "Failed to update recipe edit lock");
  };

  const dismissRecipeIssue = async (
    id: string,
    issueCode: string,
  ): Promise<RecipeOut> => {
    const res = await apiFetch(
      `/api/recipes/${id}/issues/${encodeURIComponent(issueCode)}`,
      { method: "DELETE" },
    );
    await throwOnError(res, "Failed to dismiss recipe issue");
    return res.json() as Promise<RecipeOut>;
  };

  const fetchRecipeSourceEvidence = async (
    id: string,
  ): Promise<RecipeSourceEvidence> => {
    const res = await apiFetch(`/api/recipes/${id}/source`);
    await throwOnError(res, "Failed to fetch recipe source evidence");
    return res.json() as Promise<RecipeSourceEvidence>;
  };

  const createPublicShare = async (id: string): Promise<RecipePublicShare> => {
    const res = await apiFetch(`/api/recipes/${id}/public-share`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    await throwOnError(res, "Failed to create public share link");
    return res.json() as Promise<RecipePublicShare>;
  };

  const fetchPublicRecipe = async (token: string): Promise<PublicRecipeOut> => {
    const res = await rawFetch(
      `${baseUrl}/api/public/recipes/${encodeURIComponent(token)}`,
      { credentials },
      "fetchPublicRecipe",
    );
    await throwOnError(res, "Recipe unavailable");
    return res.json() as Promise<PublicRecipeOut>;
  };

  const addPublicRecipeToLibrary = async (
    token: string,
    householdId: string,
  ): Promise<RecipeOut> => {
    const res = await apiFetch(
      `/api/public/recipes/${encodeURIComponent(token)}/add-to-library`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ household_id: householdId }),
      },
    );
    await throwOnError(res, "Failed to add recipe to library");
    return res.json() as Promise<RecipeOut>;
  };

  const listRelatedRecipes = async (id: string): Promise<RecipeOut[]> => {
    const res = await apiFetch(`/api/recipes/${id}/related`);
    await throwOnError(res, "Failed to load related recipes");
    return res.json() as Promise<RecipeOut[]>;
  };

  const setRelatedRecipes = async (
    id: string,
    recipeIds: string[],
  ): Promise<RecipeOut[]> => {
    const res = await apiFetch(`/api/recipes/${id}/related`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recipe_ids: recipeIds }),
    });
    await throwOnError(res, "Failed to update related recipes");
    return res.json() as Promise<RecipeOut[]>;
  };

  const linkRecipeImport = async (
    id: string,
    url: string,
  ): Promise<LinkedRecipeImportResult> => {
    const res = await apiFetch(`/api/recipes/${id}/linked-recipes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url }),
    });
    await throwOnError(res, "Failed to import linked recipe");
    return res.json() as Promise<LinkedRecipeImportResult>;
  };

  const deleteRecipe = async (id: string): Promise<void> => {
    const res = await apiFetch(`/api/recipes/${id}`, { method: "DELETE" });
    await throwOnError(res, "Failed to delete recipe");
  };

  const deleteRecipes = async (recipeIds: string[]): Promise<void> => {
    const res = await apiFetch("/api/recipes/delete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recipe_ids: recipeIds }),
    });
    await throwOnError(res, "Failed to delete recipes");
  };

  const duplicateRecipe = async (
    id: string,
    title: string,
    idempotencyKey: string,
    householdId?: string,
  ): Promise<RecipeOut> => {
    const res = await apiFetch(`/api/recipes/${id}/duplicate`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": idempotencyKey,
      },
      body: JSON.stringify(householdId ? { title, household_id: householdId } : { title }),
    });
    await throwOnError(res, "Failed to duplicate recipe");
    return res.json() as Promise<RecipeOut>;
  };

  const fetchStats = async (): Promise<RecipeStats> => {
    const res = await apiFetch("/api/recipes/stats");
    if (!res.ok) throw new Error("Failed to load stats");
    return res.json() as Promise<RecipeStats>;
  };

  const getAllergenRecheckStatus = async (): Promise<AllergenRecheckStatus> => {
    const res = await apiFetch("/api/recipes/allergen-recheck-status");
    await throwOnError(res, "Failed to load allergen check progress");
    return res.json() as Promise<AllergenRecheckStatus>;
  };

  const suggestSubstitute = async (
    recipeId: string,
    body: SubstituteRequest,
  ): Promise<string> => {
    const res = await apiFetch(`/api/recipes/${recipeId}/substitutes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    await throwOnError(res, "Failed to suggest substitute");
    const data = (await res.json()) as { substitute: string };
    return data.substitute;
  };

  const listRecipes = async (): Promise<RecipeOut[]> => {
    const res = await apiFetch("/api/recipes");
    if (!res.ok) throw new Error("Failed to load recipes");
    return res.json() as Promise<RecipeOut[]>;
  };

  const fetchRecipe = async (id: string): Promise<RecipeOut> => {
    const res = await apiFetch(`/api/recipes/${encodeURIComponent(id)}`);
    await throwOnError(res, "Recipe unavailable");
    return res.json() as Promise<RecipeOut>;
  };

  const searchRecipes = async (
    query: string,
    signal?: AbortSignal,
  ): Promise<RecipeOut[]> => {
    const params = new URLSearchParams({ q: query, limit: "20" });
    const res = await apiFetch(`/api/recipes/search?${params.toString()}`, {
      signal,
    });
    if (!res.ok) throw new Error("Failed to search recipes");
    return res.json() as Promise<RecipeOut[]>;
  };

  const listMyRecipes = async (): Promise<RecipeOut[]> => {
    const res = await apiFetch("/api/recipes/mine");
    if (!res.ok) throw new Error("Failed to load your recipes");
    return res.json() as Promise<RecipeOut[]>;
  };

  const setRecipeHouseholds = async (
    id: string,
    householdIds: string[],
  ): Promise<RecipeOut> => {
    const res = await apiFetch(`/api/recipes/${id}/households`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ household_ids: householdIds }),
    });
    await throwOnError(res, "Failed to update recipe households");
    return res.json() as Promise<RecipeOut>;
  };

  const removeRecipeFromHousehold = async (
    id: string,
    householdId: string,
  ): Promise<void> => {
    const res = await apiFetch(`/api/recipes/${id}/households/${householdId}`, {
      method: "DELETE",
    });
    await throwOnError(res, "Failed to remove recipe from household");
  };

  const addRecipesToHousehold = async (
    recipeIds: string[],
    householdId: string,
  ): Promise<void> => {
    const res = await apiFetch("/api/recipes/households/add", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recipe_ids: recipeIds, household_id: householdId }),
    });
    await throwOnError(res, "Failed to add recipes to household");
  };

  const moveRecipesToHousehold = async (
    recipeIds: string[],
    fromHouseholdId: string,
    toHouseholdId: string,
  ): Promise<void> => {
    const res = await apiFetch("/api/recipes/households/move", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        recipe_ids: recipeIds,
        from_household_id: fromHouseholdId,
        to_household_id: toHouseholdId,
      }),
    });
    await throwOnError(res, "Failed to move recipes to household");
  };

  const toggleFavourite = async (
    recipeId: string,
  ): Promise<{ is_favourite: boolean }> => {
    const res = await apiFetch(`/api/recipes/${recipeId}/favourite`, {
      method: "POST",
    });
    if (!res.ok) throw new Error("Failed to toggle favourite");
    return res.json() as Promise<{ is_favourite: boolean }>;
  };

  const importRecipes = async (file: File): Promise<{ imported: number }> => {
    const form = new FormData();
    form.append("file", file);
    const res = await apiFetch("/api/recipes/import", {
      method: "POST",
      body: form,
      timeoutMs: IMPORT_TIMEOUT_MS,
    });
    await throwOnError(res, "Import failed");
    return res.json() as Promise<{ imported: number }>;
  };

  const uploadThumbnail = async (
    file: File,
    recipeId: string,
  ): Promise<{ url: string }> => {
    const form = new FormData();
    form.append("file", file);
    const res = await apiFetch(
      `/api/images/thumbnail?recipe_id=${encodeURIComponent(recipeId)}`,
      {
        method: "POST",
        body: form,
      },
    );
    await throwOnError(res, "Upload failed");
    return res.json() as Promise<{ url: string }>;
  };

  // ── Meal Plan ──────────────────────────────────────────────────────────────

  const listMealPlan = async (month: string): Promise<MealPlanEntry[]> => {
    const res = await apiFetch(`/api/meal-plan?month=${month}`);
    if (!res.ok) throw new Error("Failed to load meal plan");
    return res.json() as Promise<MealPlanEntry[]>;
  };

  const getNextMealPlanEntry = async (
    from: string,
  ): Promise<MealPlanEntry | null> => {
    const res = await apiFetch(
      `/api/meal-plan/next?from=${encodeURIComponent(from)}`,
    );
    if (!res.ok) throw new Error("Failed to load next meal plan entry");
    return res.json() as Promise<MealPlanEntry | null>;
  };

  const getNextMealPlanDay = async (from: string): Promise<MealPlanEntry[]> => {
    const res = await apiFetch(
      `/api/meal-plan/next-day?from=${encodeURIComponent(from)}`,
    );
    if (!res.ok) throw new Error("Failed to load next meal plan day");
    return res.json() as Promise<MealPlanEntry[]>;
  };

  const getCookCounts = async (today: string): Promise<CookCounts> => {
    const res = await apiFetch(
      `/api/recipes/cook-counts?today=${encodeURIComponent(today)}`,
    );
    if (!res.ok) throw new ApiError("Failed to load cook counts", res.status);
    return res.json() as Promise<CookCounts>;
  };

  const getRecipePlannedDays = async (
    recipeIds: string[],
    from: string,
  ): Promise<RecipePlannedDays> => {
    const params = new URLSearchParams({ ids: recipeIds.join(","), from });
    const res = await apiFetch(`/api/recipes/planned-days?${params}`);
    if (!res.ok) throw new Error("Failed to load planned days");
    return res.json() as Promise<RecipePlannedDays>;
  };

  const addMealPlanEntries = async (
    date: string,
    items: MealPlanItemInput[],
  ): Promise<MealPlanEntry[]> => {
    const res = await apiFetch(`/api/meal-plan/${date}/entries`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        items: items.map((item) =>
          "recipeId" in item ? { recipe_id: item.recipeId } : { text: item.text },
        ),
      }),
    });
    if (!res.ok) throw new Error("Failed to add meal plan entries");
    return res.json() as Promise<MealPlanEntry[]>;
  };

  const deleteMealPlanEntryById = async (id: string): Promise<void> => {
    const res = await apiFetch(`/api/meal-plan/entries/${id}`, {
      method: "DELETE",
    });
    if (!res.ok) throw new Error("Failed to delete meal plan entry");
  };

  const moveMealPlanEntryById = async (
    id: string,
    to: string,
  ): Promise<MealPlanEntry> => {
    const res = await apiFetch(`/api/meal-plan/entries/${id}/move`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ to }),
    });
    if (!res.ok) throw new Error("Failed to move meal plan entry");
    return res.json() as Promise<MealPlanEntry>;
  };

  // ── Preferences ────────────────────────────────────────────────────────────

  const getPreferences = async (): Promise<UserPreferences> => {
    const res = await apiFetch("/api/preferences");
    if (!res.ok) throw new Error("Failed to load preferences");
    return res.json() as Promise<UserPreferences>;
  };

  const updatePreferences = async (
    data: Partial<UserPreferences>,
  ): Promise<UserPreferences> => {
    const res = await apiFetch("/api/preferences", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    if (!res.ok) throw new Error("Failed to update preferences");
    return res.json() as Promise<UserPreferences>;
  };

  const updateRecipeServingPreference = async (
    recipeId: string,
    servings: number,
  ): Promise<UserPreferences> => {
    const res = await apiFetch(`/api/preferences/recipe-servings/${recipeId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ servings }),
    });
    if (!res.ok) throw new Error("Failed to save recipe serving preference");
    return res.json() as Promise<UserPreferences>;
  };

  const updateDishTypeTile = async (
    dishType: string,
    recipeId: string | null,
  ): Promise<UserPreferences> => {
    const res = await apiFetch(`/api/preferences/dish-type-tiles/${dishType}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recipe_id: recipeId }),
    });
    if (!res.ok) throw new Error("Failed to save dish type tile");
    return res.json() as Promise<UserPreferences>;
  };

  const updateHouseholdAllergens = async (
    householdId: string,
    allergens: string[],
  ): Promise<HouseholdOut> => {
    const res = await apiFetch(`/api/households/${householdId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ allergens }),
    });
    await throwOnError(res, "Failed to update allergens");
    return res.json() as Promise<HouseholdOut>;
  };

  // ── Households ─────────────────────────────────────────────────────────────

  const createHousehold = async (
    name: string,
    color?: string,
  ): Promise<HouseholdOut> => {
    const res = await apiFetch("/api/households", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, color: color ?? "#6366f1" }),
    });
    await throwOnError(res, "Failed to create household");
    return res.json() as Promise<HouseholdOut>;
  };

  const listHouseholds = async (): Promise<HouseholdOut[]> => {
    const res = await apiFetch("/api/households");
    if (!res.ok) throw new Error("Failed to load households");
    return res.json() as Promise<HouseholdOut[]>;
  };

  const updateHousehold = async (
    id: string,
    data: { name?: string; color?: string },
  ): Promise<HouseholdOut> => {
    const res = await apiFetch(`/api/households/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    await throwOnError(res, "Failed to update household");
    return res.json() as Promise<HouseholdOut>;
  };

  const leaveHousehold = async (id: string): Promise<void> => {
    const res = await apiFetch(`/api/households/${id}/leave`, {
      method: "POST",
    });
    await throwOnError(res, "Failed to leave household");
  };

  const joinHouseholdByCode = async (
    code: string,
  ): Promise<{ active_household_id: string }> => {
    const res = await apiFetch("/api/households/join", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code }),
    });
    await throwOnError(res, "Failed to join household");
    return res.json() as Promise<{ active_household_id: string }>;
  };

  const rotateInviteCode = async (
    householdId: string,
  ): Promise<HouseholdOut> => {
    const res = await apiFetch(`/api/households/${householdId}/rotate-code`, {
      method: "POST",
    });
    await throwOnError(res, "Failed to rotate invite code");
    return res.json() as Promise<HouseholdOut>;
  };

  const listMembers = async (householdId: string): Promise<MemberOut[]> => {
    const res = await apiFetch(`/api/households/${householdId}/members`);
    if (!res.ok) throw new Error("Failed to load members");
    return res.json() as Promise<MemberOut[]>;
  };

  const removeMember = async (
    householdId: string,
    userId: string,
  ): Promise<void> => {
    const res = await apiFetch(
      `/api/households/${householdId}/members/${userId}`,
      { method: "DELETE" },
    );
    await throwOnError(res, "Failed to remove member");
  };

  const promoteMember = async (
    householdId: string,
    userId: string,
  ): Promise<MemberOut> => {
    const res = await apiFetch(
      `/api/households/${householdId}/members/${userId}/promote`,
      { method: "POST" },
    );
    await throwOnError(res, "Failed to promote member");
    return res.json() as Promise<MemberOut>;
  };

  const switchHousehold = async (householdId: string | null): Promise<void> => {
    const res = await apiFetch("/api/me/active-household", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ household_id: householdId }),
    });
    await throwOnError(res, "Failed to switch context");
  };

  const inviteUser = async (
    householdId: string,
    email: string,
  ): Promise<void> => {
    const res = await apiFetch(`/api/households/${householdId}/invitations`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
    await throwOnError(res, "Failed to send invitation");
  };

  const listInvitations = async (): Promise<InvitationOut[]> => {
    const res = await apiFetch("/api/invitations");
    if (!res.ok) throw new Error("Failed to load invitations");
    return res.json() as Promise<InvitationOut[]>;
  };

  const listSignupInvitations = async (token: string): Promise<InvitationOut[]> => {
    const res = await apiFetch("/api/auth/signup-invitations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    });
    if (!res.ok) throw new Error("Failed to load invitations");
    return res.json() as Promise<InvitationOut[]>;
  };

  const acceptInvitation = async (id: string): Promise<void> => {
    const res = await apiFetch(`/api/invitations/${id}/accept`, {
      method: "POST",
    });
    if (!res.ok) throw new Error("Failed to accept invitation");
  };

  const declineInvitation = async (id: string): Promise<void> => {
    const res = await apiFetch(`/api/invitations/${id}/decline`, {
      method: "POST",
    });
    if (!res.ok) throw new Error("Failed to decline invitation");
  };

  // ── Signup (verify-before-account) ────────────────────────────────────────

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
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { detail?: unknown };
      throw new Error(parseAuthError(err.detail));
    }
    const data = (await res.json()) as { code_pending?: boolean };
    return { codePending: data.code_pending === true };
  };

  const verifySignupCode = async (
    email: string,
    code: string,
  ): Promise<{ token: string }> => {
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
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { detail?: unknown };
      throw new Error(parseAuthError(err.detail));
    }
    return res.json() as Promise<{ token: string }>;
  };

  const requestEmailCode = async (
    email: string,
    options?: { resend?: boolean; locale?: string },
  ): Promise<{ codePending: boolean; accountExists: boolean }> => {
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
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { detail?: unknown };
      throw new Error(parseAuthError(err.detail));
    }
    const data = (await res.json()) as {
      code_pending?: boolean;
      account_exists?: boolean;
    };
    return {
      codePending: data.code_pending === true,
      accountExists: data.account_exists === true,
    };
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
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { detail?: unknown };
      throw new Error(parseAuthError(err.detail));
    }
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
      throw new Error(parseAuthError(err.detail));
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
      throw new Error(parseAuthError(err.detail));
    }
    return res.json() as Promise<{ access_token: string; token_type: string; is_new_user?: boolean }>;
  };

  const appleLogin = async (payload: {
    identity_token: string;
    nonce: string;
    authorization_code?: string | null;
    full_name?: string | null;
  }): Promise<{ access_token: string; token_type: string; is_new_user?: boolean }> => {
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
      throw new Error(parseAuthError(err.detail));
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
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { detail?: unknown };
      throw new Error(parseAuthError(data.detail));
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
    try {
      await apiFetch(logoutEndpoint, { method: "POST" });
    } catch (err) {
      reportError?.(err, "logout");
    }
  };

  const getMe = async (): Promise<AuthUser | null> => {
    const res = await apiFetch("/api/users/me");
    if (!res.ok) return null;
    return res.json() as Promise<AuthUser>;
  };

  const deleteAccount = async (): Promise<void> => {
    const res = await apiFetch("/api/users/me", { method: "DELETE" });
    await throwOnError(res, "Failed to delete account");
  };

  // ── SSE streaming (fetch-based, works on mobile too) ──────────────────────

  // ── Shopping List ──────────────────────────────────────────────────────────

  const listShoppingList = async (): Promise<ShoppingListItem[]> => {
    const res = await apiFetch("/api/shopping-list");
    if (!res.ok) throw new Error("Failed to load shopping list");
    return res.json() as Promise<ShoppingListItem[]>;
  };

  const addShoppingListItems = async (
    items: ShoppingListItemInput[],
  ): Promise<ShoppingListItem[]> => {
    const res = await apiFetch("/api/shopping-list", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items }),
    });
    await throwOnError(res, "Failed to add items");
    return res.json() as Promise<ShoppingListItem[]>;
  };

  const updateShoppingListItem = async (
    id: string,
    data: { text?: string; completed?: boolean },
  ): Promise<ShoppingListItem> => {
    const res = await apiFetch(`/api/shopping-list/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    await throwOnError(res, "Failed to update item");
    return res.json() as Promise<ShoppingListItem>;
  };

  const reorderShoppingList = async (
    category_orders: ShoppingCategoryOrders,
  ): Promise<void> => {
    const res = await apiFetch("/api/shopping-list/order", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ category_orders }),
    });
    await throwOnError(res, "Failed to reorder list");
  };

  const deleteShoppingListItem = async (id: string): Promise<void> => {
    const res = await apiFetch(`/api/shopping-list/${id}`, {
      method: "DELETE",
    });
    await throwOnError(res, "Failed to delete item");
  };

  const clearCompletedShoppingList = async (): Promise<void> => {
    const res = await apiFetch("/api/shopping-list/completed", {
      method: "DELETE",
    });
    await throwOnError(res, "Failed to clear completed items");
  };

  /**
   * Subscribes to an SSE stream, dispatching each `data:` event to onEvent, and
   * reconnects with exponential backoff whenever the stream ends. Returns an
   * unsubscribe fn.
   *
   * `onResubscribe` fires after every reconnect: events published while the
   * stream was down are gone for good, so streams that emit deltas rather than
   * full snapshots must revalidate from scratch at that point.
   */
  const subscribeStream = <TEvent>(
    path: string,
    onEvent: (event: TEvent, id?: number) => void,
    context: string,
    onResubscribe?: () => void,
    getHeaders?: () => Record<string, string>,
  ): (() => void) => {
    let stopped = false;
    let attempt = 0;
    let controller = new AbortController();
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let idleTimer: ReturnType<typeof setTimeout> | null = null;
    let watchdogFired = false;

    const clearIdleTimer = () => {
      if (idleTimer) clearTimeout(idleTimer);
      idleTimer = null;
    };

    const resetIdleTimer = () => {
      clearIdleTimer();
      idleTimer = setTimeout(() => {
        watchdogFired = true;
        controller.abort();
      }, STREAM_IDLE_TIMEOUT_MS);
    };

    const scheduleReconnect = () => {
      if (stopped) return;
      const delay = Math.min(30_000, 1_000 * 2 ** attempt++);
      reconnectTimer = setTimeout(connect, delay);
    };

    function connect(): void {
      if (stopped) return;
      controller = new AbortController();
      watchdogFired = false;
      resetIdleTimer();
      apiStreamFetch(path, controller.signal, getHeaders?.())
        .then(async (res) => {
          // The session is gone; onUnauthorized has already fired and retrying
          // would just spin against a login wall.
          if (res.status === 401) {
            stopped = true;
            return;
          }
          if (!res.ok || !res.body) return;

          const isReconnect = attempt > 0;
          attempt = 0;
          if (isReconnect) onResubscribe?.();

          const reader = res.body.getReader();
          const decoder = new TextDecoder();
          let buffer = "";
          while (!stopped) {
            const { done, value } = await reader.read();
            if (done) break;
            resetIdleTimer();
            buffer += decoder.decode(value, { stream: true });
            const chunks = buffer.split("\n\n");
            buffer = chunks.pop() ?? "";
            for (const chunk of chunks) {
              const data = chunk.match(/^data: (.+)$/m)?.[1];
              if (!data) continue;
              const rawId = chunk.match(/^id: (.+)$/m)?.[1];
              try {
                onEvent(JSON.parse(data) as TEvent, rawId ? Number(rawId) : undefined);
              } catch {
                /* ignore malformed events */
              }
            }
          }
        })
        .catch((err: unknown) => {
          if (stopped || watchdogFired) return;
          reportError?.(err, context);
        })
        .finally(() => {
          clearIdleTimer();
          scheduleReconnect();
        });
    }

    connect();

    return () => {
      stopped = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      clearIdleTimer();
      controller.abort();
    };
  };

  const getLiveEventsHeaders = (lastEventId: number | undefined): Record<string, string> =>
    lastEventId ? { "Last-Event-ID": String(lastEventId) } : {};

  const liveEvents = createLiveEventHub({
    open: (handlers, getLastEventId) =>
      subscribeStream<LiveEvent>(
        "/api/events",
        handlers.onEvent,
        "subscribeLiveEvents",
        handlers.onResubscribe,
        () => getLiveEventsHeaders(getLastEventId()),
      ),
  });

  const subscribeShoppingList = (
    onList: (items: ShoppingListItem[]) => void,
    onPresence?: (users: PresenceUser[]) => void,
  ): (() => void) =>
    liveEvents.subscribe("shoppingList", (event) => {
      if (event.type === "list_snapshot" && event.items)
        onList(event.items as ShoppingListItem[]);
      else if (event.type === "presence" && event.users)
        onPresence?.(event.users as PresenceUser[]);
    });

  const subscribeMealPlan = (onChange: () => void): (() => void) =>
    liveEvents.subscribe(
      "mealPlan",
      (event) => {
        if (event.type === "meal_plan_changed") onChange();
      },
      onChange,
    );

  const subscribeRecipes = (
    onChange: (recipeId: string | null) => void,
  ): (() => void) =>
    liveEvents.subscribe(
      "recipes",
      (event) => {
        if (event.type === "recipe_changed")
          onChange((event.id as string | null | undefined) ?? null);
      },
      () => onChange(null),
    );

  const postPresence = async (
    action: "start" | "stop" | "keepalive",
    itemId: string | null,
  ): Promise<void> => {
    if (isAuthenticated && !isAuthenticated()) return;

    const res = await apiFetch("/api/shopping-list/presence", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, item_id: itemId }),
    });
    await throwOnError(res, "Failed to update presence");
  };

  // ── Import jobs ────────────────────────────────────────────────────────────

  const enqueueImportJob = async (
    data: ImportJobEnqueue,
  ): Promise<ImportJobOut> => {
    const res = await apiFetch("/api/imports/jobs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    await throwOnError(res, "Failed to enqueue import job");
    return res.json() as Promise<ImportJobOut>;
  };

  const retryImportJob = async (id: string): Promise<ImportJob> => {
    const res = await apiFetch(`/api/imports/jobs/${id}/retry`, {
      method: "POST",
    });
    await throwOnError(res, "Failed to retry import job");
    return res.json() as Promise<ImportJob>;
  };

  const importJobAnyway = async (id: string): Promise<ImportJob> => {
    const res = await apiFetch(`/api/imports/jobs/${id}/import-anyway`, {
      method: "POST",
    });
    await throwOnError(res, "Failed to import anyway");
    return res.json() as Promise<ImportJob>;
  };

  const submitCapturedHtml = async (
    id: string,
    payload: CapturedHtmlPayload,
  ): Promise<ImportJob> => {
    const res = await apiFetch(`/api/imports/jobs/${id}/captured-html`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    await throwOnError(res, "Failed to submit captured page");
    return res.json() as Promise<ImportJob>;
  };

  const cancelImportJob = async (id: string): Promise<ImportJob> => {
    const res = await apiFetch(`/api/imports/jobs/${id}/cancel`, {
      method: "POST",
    });
    await throwOnError(res, "Failed to cancel import job");
    return res.json() as Promise<ImportJob>;
  };

  const dismissImportJob = async (id: string): Promise<void> => {
    const res = await apiFetch(`/api/imports/jobs/${id}/dismiss`, {
      method: "POST",
    });
    await throwOnError(res, "Failed to dismiss import job");
  };

  const registerDevice = async (
    installationId: string,
    token: string,
  ): Promise<void> => {
    const res = await apiFetch("/api/devices", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ installation_id: installationId, token }),
    });
    await throwOnError(res, "Failed to register notifications");
  };

  const unregisterDevice = async (installationId: string): Promise<void> => {
    const res = await apiFetch(
      `/api/devices/${encodeURIComponent(installationId)}`,
      { method: "DELETE" },
    );
    await throwOnError(res, "Failed to unregister notifications");
  };

  const subscribeImportJobs = (
    onSnapshot: (snapshot: ImportJobsSnapshot) => void,
    onEvent: (event: { id: number; type: string; job: ImportJob }) => void,
  ): (() => void) =>
    liveEvents.subscribe("importJobs", (event, id) => {
      const { channel: _channel, event: type, ...payload } = event;
      if (!type) return;
      if (type === "import_jobs.snapshot")
        onSnapshot(payload as unknown as ImportJobsSnapshot);
      else onEvent({ id: id ?? 0, type, job: payload as unknown as ImportJob });
    });

  return {
    saveRecipe,
    updateRecipe,
    setRecipeEditLock,
    dismissRecipeIssue,
    fetchRecipeSourceEvidence,
    createPublicShare,
    fetchPublicRecipe,
    addPublicRecipeToLibrary,
    listRelatedRecipes,
    setRelatedRecipes,
    linkRecipeImport,
    deleteRecipe,
    deleteRecipes,
    duplicateRecipe,
    fetchStats,
    getAllergenRecheckStatus,
    listRecipes,
    fetchRecipe,
    searchRecipes,
    subscribeRecipes,
    listMyRecipes,
    setRecipeHouseholds,
    removeRecipeFromHousehold,
    addRecipesToHousehold,
    moveRecipesToHousehold,
    toggleFavourite,
    importRecipes,
    uploadThumbnail,
    listMealPlan,
    getNextMealPlanEntry,
    getNextMealPlanDay,
    getCookCounts,
    getRecipePlannedDays,
    addMealPlanEntries,
    deleteMealPlanEntryById,
    moveMealPlanEntryById,
    subscribeMealPlan,
    getPreferences,
    updatePreferences,
    suggestSubstitute,
    updateRecipeServingPreference,
    updateDishTypeTile,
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
    switchHousehold,
    inviteUser,
    listInvitations,
    listSignupInvitations,
    acceptInvitation,
    declineInvitation,
    requestSignupCode,
    verifySignupCode,
    requestEmailCode,
    verifyEmailCode,
    completeSignup,
    googleLogin,
    appleLogin,
    login,
    logout,
    getMe,
    deleteAccount,
    enqueueImportJob,
    retryImportJob,
    importJobAnyway,
    submitCapturedHtml,
    cancelImportJob,
    dismissImportJob,
    registerDevice,
    unregisterDevice,
    subscribeImportJobs,
    listShoppingList,
    addShoppingListItems,
    updateShoppingListItem,
    reorderShoppingList,
    deleteShoppingListItem,
    clearCompletedShoppingList,
    subscribeShoppingList,
    postPresence,
  };
};

export type ApiClient = ReturnType<typeof createApiClient>;
