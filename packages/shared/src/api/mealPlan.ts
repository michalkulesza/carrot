import type {
  MealPlanEntry,
  MealPlanItemInput,
  CookCounts,
  MealPlanInsights,
  RecipePlannedDays,
} from "../types";
import type { ApiCore } from "./core";
import { ApiError } from "./errors";
import type { LiveEvents } from "./live";

export const createMealPlanApi = (
  { apiFetch }: ApiCore,
  liveEvents: LiveEvents,
) => {
  const listMealPlan = async (month: string): Promise<MealPlanEntry[]> => {
    const res = await apiFetch(`/api/meal-plan?month=${month}`);
    if (!res.ok) throw new Error("Failed to load meal plan");
    return res.json() as Promise<MealPlanEntry[]>;
  };

  /** XLSX of the days `start`..`end` (inclusive, `YYYY-MM-DD`). */
  const exportMealPlanXlsx = async (start: string, end: string): Promise<Blob> => {
    const res = await apiFetch(
      `/api/export/meal-plan.xlsx?start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`,
      { timeoutMs: 60_000 },
    );
    if (!res.ok) throw new ApiError("Failed to export meal plan", res.status);
    return res.blob();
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

  const getMealPlanInsights = async (
    today: string,
  ): Promise<MealPlanInsights> => {
    const res = await apiFetch(
      `/api/meal-plan/insights?today=${encodeURIComponent(today)}`,
    );
    if (!res.ok) throw new ApiError("Failed to load meal plan insights", res.status);
    return res.json() as Promise<MealPlanInsights>;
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

  const setMealPlanEntryShopped = async (
    id: string,
    shopped: boolean,
  ): Promise<MealPlanEntry> => {
    const res = await apiFetch(`/api/meal-plan/entries/${id}/shopped`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ shopped }),
    });
    if (!res.ok) throw new Error("Failed to update meal plan entry");
    return res.json() as Promise<MealPlanEntry>;
  };

  const subscribeMealPlan = (onChange: () => void): (() => void) =>
    liveEvents.subscribe(
      "mealPlan",
      (event) => {
        if (event.type === "meal_plan_changed") onChange();
      },
      onChange,
    );

  return {
    listMealPlan,
    exportMealPlanXlsx,
    getNextMealPlanEntry,
    getNextMealPlanDay,
    getCookCounts,
    getMealPlanInsights,
    getRecipePlannedDays,
    addMealPlanEntries,
    deleteMealPlanEntryById,
    moveMealPlanEntryById,
    setMealPlanEntryShopped,
    subscribeMealPlan,
  };
};
