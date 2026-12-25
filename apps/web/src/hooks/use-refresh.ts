import { useCallback } from "react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";

/**
 * Marks all loaded data as old, so what is on screen is loaded again. Notes
 * are left out: a new copy would replace typing that is not saved yet.
 */
export const refreshData = (queryClient: QueryClient) =>
  queryClient.invalidateQueries({
    predicate: ({ queryKey: [path] }) =>
      !(Array.isArray(path) && path[0] === "notes"),
  });

/** Call it after a change. `router.refresh()` does not reload query data. */
export function useRefresh() {
  const queryClient = useQueryClient();
  return useCallback(() => void refreshData(queryClient), [queryClient]);
}
