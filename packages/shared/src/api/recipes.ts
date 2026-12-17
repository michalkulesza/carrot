import type {
  RecipeSaveRequest,
  RecipeOut,
  RecipeStats,
  AllergenRecheckStatus,
  SubstituteRequest,
  LinkedRecipeImportResult,
  PublicRecipeOut,
  RecipeSourceEvidence,
  RecipePublicShare,
  UnitPreviewRequest,
  UnitPreviewResponse,
} from "../types";
import type { ApiCore } from "./core";
import { EXPORT_TIMEOUT_MS, IMPORT_TIMEOUT_MS, UPLOAD_TIMEOUT_MS } from "./core";
import { PartialBulkError } from "./errors";
import type { LiveEvents } from "./live";

/** Matches the API's MAX_BULK_RECIPE_IDS (services/api/src/api/models.py). */
export const BULK_RECIPE_ID_LIMIT = 500;

/** Runs `send` over `ids` in sequential chunks; a failure reports how many ids were already applied. */
export const sendInChunks = async (
  ids: string[],
  send: (chunk: string[]) => Promise<void>,
): Promise<void> => {
  for (let i = 0; i < ids.length; i += BULK_RECIPE_ID_LIMIT) {
    try {
      await send(ids.slice(i, i + BULK_RECIPE_ID_LIMIT));
    } catch (err) {
      if (i === 0) throw err;
      throw new PartialBulkError(err, i, ids.length);
    }
  }
};

export const createRecipesApi = (
  { baseUrl, credentials, rawFetch, apiFetch, throwOnError }: ApiCore,
  liveEvents: LiveEvents,
) => {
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

  // Previews how an ingredient line converts to metric and imperial, with the same converter the save uses.
  const unitPreview = async (
    data: UnitPreviewRequest,
    signal?: AbortSignal,
  ): Promise<UnitPreviewResponse> => {
    const res = await apiFetch("/api/recipes/unit-preview", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
      signal,
    });
    await throwOnError(res, "Failed to preview unit conversion");
    return res.json() as Promise<UnitPreviewResponse>;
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

  const revokePublicShare = async (id: string): Promise<void> => {
    const res = await apiFetch(`/api/recipes/${id}/public-share`, {
      method: "DELETE",
    });
    await throwOnError(res, "Failed to stop sharing");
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

  const deleteRecipes = (recipeIds: string[]): Promise<void> =>
    sendInChunks(recipeIds, async (chunk) => {
      const res = await apiFetch("/api/recipes/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recipe_ids: chunk }),
      });
      await throwOnError(res, "Failed to delete recipes");
    });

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
    await throwOnError(res, "Failed to load stats");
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
    await throwOnError(res, "Failed to load recipes");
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
    await throwOnError(res, "Failed to search recipes");
    return res.json() as Promise<RecipeOut[]>;
  };

  const listMyRecipes = async (): Promise<RecipeOut[]> => {
    const res = await apiFetch("/api/recipes/mine");
    await throwOnError(res, "Failed to load your recipes");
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

  const addRecipesToHousehold = (
    recipeIds: string[],
    householdId: string,
  ): Promise<void> =>
    sendInChunks(recipeIds, async (chunk) => {
      const res = await apiFetch("/api/recipes/households/add", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recipe_ids: chunk, household_id: householdId }),
      });
      await throwOnError(res, "Failed to add recipes to household");
    });

  const moveRecipesToHousehold = (
    recipeIds: string[],
    fromHouseholdId: string,
    toHouseholdId: string,
  ): Promise<void> =>
    sendInChunks(recipeIds, async (chunk) => {
      const res = await apiFetch("/api/recipes/households/move", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recipe_ids: chunk,
          from_household_id: fromHouseholdId,
          to_household_id: toHouseholdId,
        }),
      });
      await throwOnError(res, "Failed to move recipes to household");
    });

  const toggleFavourite = async (
    recipeId: string,
  ): Promise<{ is_favourite: boolean }> => {
    const res = await apiFetch(`/api/recipes/${recipeId}/favourite`, {
      method: "POST",
    });
    await throwOnError(res, "Failed to toggle favourite");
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
        timeoutMs: UPLOAD_TIMEOUT_MS,
      },
    );
    await throwOnError(res, "Upload failed");
    return res.json() as Promise<{ url: string }>;
  };

  /** CSV of every recipe the user can see. */
  const exportRecipesCsv = async (): Promise<Blob> => {
    const res = await apiFetch("/api/recipes/export", {
      timeoutMs: EXPORT_TIMEOUT_MS,
    });
    await throwOnError(res, "Export failed");
    return res.blob();
  };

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

  return {
    saveRecipe,
    updateRecipe,
    unitPreview,
    setRecipeEditLock,
    dismissRecipeIssue,
    fetchRecipeSourceEvidence,
    createPublicShare,
    revokePublicShare,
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
    suggestSubstitute,
    listRecipes,
    fetchRecipe,
    searchRecipes,
    listMyRecipes,
    setRecipeHouseholds,
    removeRecipeFromHousehold,
    addRecipesToHousehold,
    moveRecipesToHousehold,
    toggleFavourite,
    importRecipes,
    uploadThumbnail,
    exportRecipesCsv,
    subscribeRecipes,
  };
};
