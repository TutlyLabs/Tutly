import { api } from "@/trpc/react";

/** Without a worker an upload would never become a video. */
export const useCanUpload = () =>
  api.videos.canUpload.useQuery(undefined, {
    staleTime: 60_000,
    // A new answer must not take the form away from a running upload.
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  }).data?.isReady ?? false;
