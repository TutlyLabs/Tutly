"use client";

import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { httpBatchStreamLink, loggerLink } from "@trpc/client";
import { createTRPCReact } from "@trpc/react-query";
import { type inferRouterInputs, type inferRouterOutputs } from "@trpc/server";
import { useState } from "react";
import SuperJSON from "superjson";

import { type AppRouter } from "@tutly/api";
import { createQueryClient } from "./query-client";
import { getBearerToken } from "@/lib/bearer-token";
import { getPreviewUrl, NODE_ENV } from "@/lib/constants";
import { authClient } from "@/server/auth/client";
import { isCapacitorBuild } from "@/lib/native";
import { capacitorAsyncStorage } from "@/lib/persist-storage";

let clientQueryClientSingleton: QueryClient | undefined = undefined;
const getQueryClient = () => {
  if (typeof window === "undefined") return createQueryClient();
  clientQueryClientSingleton ??= createQueryClient({
    onUnauthorized: () => authClient.$store.notify("$sessionSignal"),
  });
  return clientQueryClientSingleton;
};

export const api: ReturnType<typeof createTRPCReact<AppRouter>> =
  createTRPCReact<AppRouter>();

export type RouterInputs = inferRouterInputs<AppRouter>;
export type RouterOutputs = inferRouterOutputs<AppRouter>;

const serverUrl = () => getPreviewUrl().replace(/\/$/, "");
const apiUrl = () => `${serverUrl()}/api/trpc`;

function requestHeaders() {
  const headers = new Headers();
  headers.set("x-trpc-source", "nextjs-react");
  const token = getBearerToken();
  if (token) headers.set("authorization", `Bearer ${token}`);
  return headers;
}

/** Asks a route of the server that is no procedure. */
export const askServer = (path: string, init: RequestInit) =>
  fetch(`${serverUrl()}${path}`, {
    ...init,
    credentials: "include",
    headers: requestHeaders(),
  });

/** Outlives the page, which an ordinary mutation does not. */
export async function saveWhileLeaving(
  input: RouterInputs["videos"]["saveProgress"],
) {
  const headers = requestHeaders();
  headers.set("content-type", "application/json");
  const response = await fetch(`${apiUrl()}/videos.saveProgress`, {
    method: "POST",
    keepalive: true,
    headers,
    body: SuperJSON.stringify(input),
  });
  if (!response.ok) throw new Error("The place in the video was not saved");
}

export function TRPCReactProvider(props: { children: React.ReactNode }) {
  const queryClient = getQueryClient();

  const [trpcClient] = useState(() =>
    api.createClient({
      links: [
        loggerLink({
          enabled: (op) =>
            NODE_ENV === "development" ||
            (op.direction === "down" && op.result instanceof Error),
        }),
        httpBatchStreamLink({
          transformer: SuperJSON,
          url: apiUrl(),
          headers: requestHeaders,
        }),
      ],
    }),
  );

  if (isCapacitorBuild) {
    return (
      <PersistQueryClientProvider
        client={queryClient}
        persistOptions={{
          persister: createAsyncStoragePersister({
            storage: capacitorAsyncStorage,
            key: "tutly:rq-cache",
            serialize: (data) => SuperJSON.stringify(data),
            deserialize: (data) => SuperJSON.parse(data),
            throttleTime: 1000,
          }),
          maxAge: 1000 * 60 * 60 * 24 * 7,
          // A new value drops what older versions saved on the device.
          buster: "2",
        }}
        onSuccess={() => {
          void queryClient.resumePausedMutations();
        }}
      >
        <api.Provider client={trpcClient} queryClient={queryClient}>
          {props.children}
        </api.Provider>
      </PersistQueryClientProvider>
    );
  }

  return (
    <QueryClientProvider client={queryClient}>
      <api.Provider client={trpcClient} queryClient={queryClient}>
        {props.children}
      </api.Provider>
    </QueryClientProvider>
  );
}
