import { api } from "@/trpc/react";

/**
 * Whether a student learns to code. Most do, so nothing waits for the answer.
 * The menu asks the same, so this costs no request.
 */
export function useCodes() {
  const { data } = api.menu.student.useQuery(undefined, { staleTime: 60_000 });
  return data?.usesCode ?? true;
}
