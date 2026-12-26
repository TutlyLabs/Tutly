import {
  defaultShouldDehydrateQuery,
  MutationCache,
  QueryCache,
  QueryClient,
} from "@tanstack/react-query";
import { isTRPCClientError } from "@trpc/client";
import { toast } from "sonner";
import SuperJSON from "superjson";

import type { AppRouter } from "@tutly/api";

const DEFAULT_MESSAGE = "Something went wrong. Please try again.";

function httpStatusOf(error: unknown): number | undefined {
  return isTRPCClientError<AppRouter>(error)
    ? error.data?.httpStatus
    : undefined;
}

/** The session check shows the page for it, so it never needs a message. */
const isPasswordMissing = (error: unknown) =>
  error instanceof Error && error.message === "PASSWORD_CHANGE_REQUIRED";

const SESSION_EXPIRED_MESSAGE =
  "Your session has expired. Please sign in again.";

function messageOf(error: unknown): string {
  const status = httpStatusOf(error);
  if (
    status === 401 &&
    error instanceof Error &&
    error.message === "UNAUTHORIZED"
  ) {
    return SESSION_EXPIRED_MESSAGE;
  }
  // 5xx messages are internal detail; only client-fault errors carry text
  // meant for a human.
  if (status !== undefined && status < 500 && error instanceof Error) {
    return error.message || DEFAULT_MESSAGE;
  }
  return DEFAULT_MESSAGE;
}

/** One toast for failures that hit every call of a page at the same time. */
function toastIdOf(error: unknown, message: string): string | undefined {
  if (message === SESSION_EXPIRED_MESSAGE) return "session-expired";
  if (httpStatusOf(error) === 429) return "rate-limited";
  return undefined;
}

// Queries render their own empty/error states, so only mutations toast by
// default. Both caches still stop the silent-failure case where a call site
// forgets `onError`.
function reportError(error: unknown) {
  if (typeof window === "undefined" || isPasswordMissing(error)) return;
  const message = messageOf(error);
  toast.error(message, { id: toastIdOf(error, message) });
}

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
        reportError(error);
      },
    }),
    mutationCache: new MutationCache({
      onError: (error, _vars, _ctx, mutation) => {
        checkUnauthorized(error);
        if (mutation.options.onError) return;
        reportError(error);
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
