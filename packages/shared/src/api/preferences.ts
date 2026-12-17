import type {
  UserPreferences,
  HouseholdOut,
} from "../types";

/** The fields PUT /api/preferences accepts (the server ignores everything else, e.g. the per-recipe overrides). */
export type UserPreferencesUpdate = Partial<
  Pick<
    UserPreferences,
    | "week_start_day"
    | "auto_substitute"
    | "personal_allergens"
    | "language"
    | "unit_system"
    | "shopping_categories"
    | "show_completed_shopping_items"
    | "analytics_consent"
    | "ai_consent"
    | "notify_household_activity"
  >
>;
import type { ApiCore } from "./core";

export const createPreferencesApi = (
  { apiFetch, throwOnError }: ApiCore,
) => {
  const getPreferences = async (): Promise<UserPreferences> => {
    const res = await apiFetch("/api/preferences");
    await throwOnError(res, "Failed to load preferences");
    return res.json() as Promise<UserPreferences>;
  };

  const updatePreferences = async (
    data: UserPreferencesUpdate,
  ): Promise<UserPreferences> => {
    const res = await apiFetch("/api/preferences", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    await throwOnError(res, "Failed to update preferences");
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
    await throwOnError(res, "Failed to save recipe serving preference");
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
    await throwOnError(res, "Failed to save dish type tile");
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

  return {
    getPreferences,
    updatePreferences,
    updateRecipeServingPreference,
    updateDishTypeTile,
    updateHouseholdAllergens,
  };
};
