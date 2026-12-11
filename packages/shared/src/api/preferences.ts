import type {
  UserPreferences,
  HouseholdOut,
} from "../types";
import type { ApiCore } from "./core";

export const createPreferencesApi = (
  { apiFetch, throwOnError }: ApiCore,
) => {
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

  return {
    getPreferences,
    updatePreferences,
    updateRecipeServingPreference,
    updateDishTypeTile,
    updateHouseholdAllergens,
  };
};
