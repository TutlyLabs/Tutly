import { useCallback } from "react";

import { api } from "@/trpc/react";

/** Files in a note are private, so each address is asked for and ends soon. */
export function useFileAddress(fileId: string) {
  const { client } = api.useUtils();
  return useCallback(async () => {
    const answer = await client.fileupload.getDownloadUrl.mutate({ fileId });
    const url = typeof answer === "string" ? answer : answer?.signedUrl;
    if (!url) throw new Error("The file has no address");
    return url;
  }, [client, fileId]);
}
