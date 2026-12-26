import { useEffect, useState } from "react";

import { isNative } from "@/lib/native";
import { getOfflineVideo } from "@/lib/offline-video";

/** The address of the copy that the installed app saved, if there is one. */
export function useOfflineCopy(videoId: string) {
  const [copy, setCopy] = useState<string | null>(null);
  useEffect(() => {
    if (!isNative()) return;
    let isGone = false;
    void getOfflineVideo(videoId).then((saved) => {
      if (!isGone) setCopy(saved?.localPlaylistUri ?? null);
    });
    return () => {
      isGone = true;
    };
  }, [videoId]);
  return copy;
}
