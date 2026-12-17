import { createApiCore, type ApiClientConfig } from "./core";
import { createLiveEvents } from "./live";
import { createRecipesApi } from "./recipes";
import { createMealPlanApi } from "./mealPlan";
import { createPreferencesApi } from "./preferences";
import { createHouseholdsApi } from "./households";
import { createAuthApi } from "./auth";
import { createAccountApi } from "./account";
import { createShoppingListApi } from "./shoppingList";
import { createImportsApi } from "./imports";

export type { ApiClientConfig, StreamFetchInit } from "./core";
export type { VerifyEmailCodeResult } from "./auth";

export const createApiClient = (config: ApiClientConfig) => {
  const core = createApiCore(config);
  const liveEvents = createLiveEvents(core);

  return {
    /** Reconnects the live event stream, e.g. after the active household changed. */
    restartLiveEvents: liveEvents.restart,
    ...createRecipesApi(core, liveEvents),
    ...createMealPlanApi(core, liveEvents),
    ...createPreferencesApi(core),
    ...createHouseholdsApi(core),
    ...createAuthApi(core),
    ...createAccountApi(core),
    ...createImportsApi(core, liveEvents),
    ...createShoppingListApi(core, liveEvents),
  };
};

export type ApiClient = ReturnType<typeof createApiClient>;
