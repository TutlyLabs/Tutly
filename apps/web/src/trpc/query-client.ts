import type { NetworkMode } from "@tanstack/react-query";
import {
  defaultShouldDehydrateQuery,
  MutationCache,
  QueryCache,
  QueryClient,
} from "@tanstack/react-query";
import { isTRPCClientError } from "@trpc/client";
import SuperJSON from "superjson";

import type { AppRouter } from "@tutly/api";
import { toast } from "@tutly/ui/toast";

function httpStatusOf(error: unknown): number | undefined {
  return isTRPCClientError<AppRouter>(error)
    ? error.data?.httpStatus
    : undefined;
}

/** The session check shows the page for it, so it never needs a message. */
const isPasswordMissing = (error: unknown) =>
  error instanceof Error && error.message === "PASSWORD_CHANGE_REQUIRED";

// Queries render their own empty/error states, so only mutations toast by
// default. Both caches still stop the silent-failure case where a call site
// forgets `onError`.
function reportError(error: unknown) {
  if (typeof window === "undefined" || isPasswordMissing(error)) return;
  toast.report(error);
}

/** Everything else waits for the network by itself. */
const wasNotSent = ({ networkMode }: { networkMode?: NetworkMode }) =>
  networkMode === "always" && navigator.onLine === false;

export interface CreateQueryClientOptions {
  /** Re-checks the session: after a 401, or when a new password is due. */
  onUnauthorized?: () => void;
}

export const createQueryClient = ({
  onUnauthorized,
}: CreateQueryClientOptions = {}) => {
  const checkUnauthorized = (error: unknown) => {
    if (httpStatusOf(error) === 401 || isPasswordMissing(error)) {
      onUnauthorized?.();
    }
  };

  return new QueryClient({
    queryCache: new QueryCache({
      onError: (error, query) => {
        checkUnauthorized(error);
        // A query that already has data on screen refetching in the background
        // should not interrupt the user.
        if (query.state.data !== undefined) return;
        // A dead link, for example: the whole page says so already.
        if (query.meta?.isSaidByPage) return;
        reportError(error);
      },
    }),
    mutationCache: new MutationCache({
      onError: (error, _vars, _ctx, mutation) => {
        checkUnauthorized(error);
        if (mutation.options.onError) return;
        reportError(
          wasNotSent(mutation.options)
            ? "Not changed, you are offline."
            : error,
        );
      },
    }),
    defaultOptions: {
      queries: {
        // With SSR, we usually want to set some default staleTime
        // above 0 to avoid refetching immediately on the client
        staleTime: 30 * 1000,
        retry: (failureCount, error) => {
          const status = httpStatusOf(error);
          // 4xx (NOT_FOUND, FORBIDDEN, BAD_REQUEST…) will never succeed on a
          // retry; only retry genuine server/network faults.
          if (status !== undefined && status < 500) return false;
          return failureCount < 2;
        },
      },
      mutations: {
        retry: false,
      },
      dehydrate: {
        serializeData: SuperJSON.serialize,
        // The app saves this on the device, and a waiting change holds form input.
        shouldDehydrateMutation: () => false,
        shouldDehydrateQuery: (query) =>
          defaultShouldDehydrateQuery(query) ||
          query.state.status === "pending",
      },
      hydrate: {
        deserializeData: SuperJSON.deserialize,
      },
    },
  });
};
