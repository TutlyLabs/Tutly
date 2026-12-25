import type { QueryClient, QueryKey } from "@tanstack/react-query";

type Snapshot = [QueryKey, unknown][];

/**
 * Handlers for a mutation whose result should show at once: every cached page
 * under `queryKey` changes immediately, goes back if the server refuses, and is
 * fetched again afterwards.
 */
export function optimisticUpdate<Data, Variables>({
  client,
  queryKey,
  apply,
  onError,
}: {
  client: QueryClient;
  queryKey: QueryKey;
  apply: (data: Data, variables: Variables) => Data;
  onError?: (error: Error, variables: Variables) => void;
}) {
  return {
    onMutate: async (variables: Variables): Promise<{ before: Snapshot }> => {
      await client.cancelQueries({ queryKey });
      const before = client.getQueriesData({ queryKey });
      client.setQueriesData<Data>({ queryKey }, (data) =>
        data === undefined ? data : apply(data, variables),
      );
      return { before };
    },
    onError: (
      error: Error,
      variables: Variables,
      context?: { before: Snapshot },
    ) => {
      context?.before.forEach(([key, data]) => client.setQueryData(key, data));
      onError?.(error, variables);
    },
    onSettled: () => client.invalidateQueries({ queryKey }),
  };
}
