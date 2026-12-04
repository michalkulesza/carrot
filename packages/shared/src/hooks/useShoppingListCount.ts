import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useApiClient } from "../api/context";
import type { ShoppingListItem } from "../types";

const countOpenItems = (items: ShoppingListItem[]) =>
  items.filter((item) => !item.completed).length;

// Counts come from the app-wide live stream's list snapshots, so no extra request is made.
export const useShoppingListCount = (enabled: boolean): number | null => {
  const api = useApiClient();
  const qc = useQueryClient();
  const [count, setCount] = useState<number | null>(() => {
    const cached = qc.getQueryData<ShoppingListItem[]>(["shopping-list"]);

    return cached ? countOpenItems(cached) : null;
  });

  useEffect(() => {
    if (!enabled) return;

    return api.subscribeShoppingList((items) => setCount(countOpenItems(items)));
  }, [api, enabled]);

  return count;
};
