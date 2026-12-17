import type {
  MealPlanEntry,
  MealPlanItemInput,
  CookCounts,
  MealPlanInsights,
  RecipePlannedDays,
} from "../types";
import type { ApiCore } from "./core";
import { EXPORT_TIMEOUT_MS } from "./core";
import type { LiveEvents } from "./live";

export const createMealPlanApi = (
  { apiFetch, throwOnError }: ApiCore,
  liveEvents: LiveEvents,
) => {
  const listMealPlan = async (month: string): Promise<MealPlanEntry[]> => {
    const res = await apiFetch(`/api/meal-plan?month=${month}`);
    await throwOnError(res, "Failed to load meal plan");
    return res.json() as Promise<MealPlanEntry[]>;
  };

  /**
   * XLSX of the days `start`..`end` (inclusive, `YYYY-MM-DD`). `lang` localizes the day names;
   * `weekStart` (0 = Sunday … 6 = Saturday) is the first column.
   */
  const exportMealPlanXlsx = async (
    start: string,
    end: string,
    lang = "en",
    weekStart = 1,
  ): Promise<Blob> => {
    const query = new URLSearchParams({ start, end, lang, week_start: String(weekStart) });
    const res = await apiFetch(
      `/api/export/meal-plan.xlsx?${query.toString()}`,
      { timeoutMs: EXPORT_TIMEOUT_MS },
    );
    await throwOnError(res, "Failed to export meal plan");
    return res.blob();
  };

  const getNextMealPlanEntry = async (
    from: string,
  ): Promise<MealPlanEntry | null> => {
    const res = await apiFetch(
      `/api/meal-plan/next?from=${encodeURIComponent(from)}`,
    );
    await throwOnError(res, "Failed to load next meal plan entry");
    return res.json() as Promise<MealPlanEntry | null>;
  };

  const getNextMealPlanDay = async (from: string): Promise<MealPlanEntry[]> => {
    const res = await apiFetch(
      `/api/meal-plan/next-day?from=${encodeURIComponent(from)}`,
    );
    await throwOnError(res, "Failed to load next meal plan day");
    return res.json() as Promise<MealPlanEntry[]>;
  };

  const getCookCounts = async (today: string): Promise<CookCounts> => {
    const res = await apiFetch(
      `/api/recipes/cook-counts?today=${encodeURIComponent(today)}`,
    );
    await throwOnError(res, "Failed to load cook counts");
    return res.json() as Promise<CookCounts>;
  };

  const getMealPlanInsights = async (
    today: string,
  ): Promise<MealPlanInsights> => {
    const res = await apiFetch(
      `/api/meal-plan/insights?today=${encodeURIComponent(today)}`,
    );
    await throwOnError(res, "Failed to load meal plan insights");
    return res.json() as Promise<MealPlanInsights>;
  };

  const getRecipePlannedDays = async (
    recipeIds: string[],
    from: string,
  ): Promise<RecipePlannedDays> => {
    const params = new URLSearchParams({ ids: recipeIds.join(","), from });
    const res = await apiFetch(`/api/recipes/planned-days?${params}`);
    await throwOnError(res, "Failed to load planned days");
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
    await throwOnError(res, "Failed to add meal plan entries");
    return res.json() as Promise<MealPlanEntry[]>;
  };

  const deleteMealPlanEntryById = async (id: string): Promise<void> => {
    const res = await apiFetch(`/api/meal-plan/entries/${id}`, {
      method: "DELETE",
    });
    await throwOnError(res, "Failed to delete meal plan entry");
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
    await throwOnError(res, "Failed to move meal plan entry");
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
    await throwOnError(res, "Failed to update meal plan entry");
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
