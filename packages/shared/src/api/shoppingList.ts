import type {
  ShoppingListItem,
  PresenceUser,
  ShoppingListItemInput,
  ShoppingCategoryOrders,
  BuyAgainSuggestion,
} from "../types";
import type { ApiCore } from "./core";
import { PartialBulkError } from "./errors";
import type { LiveEvents } from "./live";

// Server cap on items per add request; larger adds are sent in batches.
const ADD_ITEMS_LIMIT = 500;

export const createShoppingListApi = (
  { isAuthenticated, apiFetch, throwOnError }: ApiCore,
  liveEvents: LiveEvents,
) => {
  const listShoppingList = async (): Promise<ShoppingListItem[]> => {
    const res = await apiFetch("/api/shopping-list");
    await throwOnError(res, "Failed to load shopping list");
    return res.json() as Promise<ShoppingListItem[]>;
  };

  const getBuyAgain = async (limit = 24): Promise<BuyAgainSuggestion[]> => {
    const res = await apiFetch(`/api/shopping-list/buy-again?limit=${limit}`);
    await throwOnError(res, "Failed to load buy again suggestions");
    return res.json() as Promise<BuyAgainSuggestion[]>;
  };

  const addShoppingListItems = async (
    items: ShoppingListItemInput[],
  ): Promise<ShoppingListItem[]> => {
    const added: ShoppingListItem[] = [];
    for (let i = 0; i < items.length; i += ADD_ITEMS_LIMIT) {
      try {
        const res = await apiFetch("/api/shopping-list", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ items: items.slice(i, i + ADD_ITEMS_LIMIT) }),
        });
        await throwOnError(res, "Failed to add items");
        added.push(...((await res.json()) as ShoppingListItem[]));
      } catch (error) {
        if (i === 0) throw error;
        throw new PartialBulkError(error, i, items.length);
      }
    }
    return added;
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

  // Server cap per request; callers chunk larger batches.
  const BULK_LIMIT = 200;

  const deleteShoppingListItems = async (ids: string[]): Promise<string[]> => {
    const deleted: string[] = [];
    for (let i = 0; i < ids.length; i += BULK_LIMIT) {
      const res = await apiFetch("/api/shopping-list/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: ids.slice(i, i + BULK_LIMIT) }),
      });
      await throwOnError(res, "Failed to delete items");
      deleted.push(...((await res.json()) as { deleted_ids: string[] }).deleted_ids);
    }
    return deleted;
  };

  const setShoppingListItemsCompleted = async (
    ids: string[],
    completed: boolean,
  ): Promise<string[]> => {
    const updated: string[] = [];
    for (let i = 0; i < ids.length; i += BULK_LIMIT) {
      const res = await apiFetch("/api/shopping-list/bulk-complete", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: ids.slice(i, i + BULK_LIMIT), completed }),
      });
      await throwOnError(res, "Failed to update items");
      updated.push(...((await res.json()) as { updated_ids: string[] }).updated_ids);
    }
    return updated;
  };

  const clearCompletedShoppingList = async (): Promise<void> => {
    const res = await apiFetch("/api/shopping-list/completed", {
      method: "DELETE",
    });
    await throwOnError(res, "Failed to clear completed items");
  };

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

  return {
    listShoppingList,
    getBuyAgain,
    addShoppingListItems,
    updateShoppingListItem,
    reorderShoppingList,
    deleteShoppingListItem,
    deleteShoppingListItems,
    setShoppingListItemsCompleted,
    clearCompletedShoppingList,
    subscribeShoppingList,
    postPresence,
  };
};
