import type {
  ShoppingListItem,
  PresenceUser,
  ShoppingListItemInput,
  ShoppingCategoryOrders,
  BuyAgainSuggestion,
} from "../types";
import type { ApiCore } from "./core";
import type { LiveEvents } from "./live";

export const createShoppingListApi = (
  { isAuthenticated, apiFetch, throwOnError }: ApiCore,
  liveEvents: LiveEvents,
) => {
  const listShoppingList = async (): Promise<ShoppingListItem[]> => {
    const res = await apiFetch("/api/shopping-list");
    if (!res.ok) throw new Error("Failed to load shopping list");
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
    clearCompletedShoppingList,
    subscribeShoppingList,
    postPresence,
  };
};
