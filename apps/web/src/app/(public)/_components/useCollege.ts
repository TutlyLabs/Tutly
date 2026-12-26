import { api } from "@/trpc/react";

/** The college this address belongs to. Undefined while nobody knows yet. */
export function useCollege() {
  const { data, isLoading } = api.college.atThisAddress.useQuery(undefined, {
    staleTime: Infinity,
    retry: false,
  });
  return isLoading ? undefined : (data ?? null);
}
