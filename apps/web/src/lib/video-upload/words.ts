import { formatBytes } from "@tutly/utils";

import type { VideoUpload } from "./uploads";

const MINUTE = 60;

function timeLeft({ size, loaded, bytesPerSec }: VideoUpload) {
  // Below that a number of minutes would only frighten.
  if (bytesPerSec < 1024) return null;
  const minutes = Math.round((size - loaded) / bytesPerSec / MINUTE);
  if (minutes < 1) return "less than a minute";
  if (minutes < 60)
    return `about ${minutes} ${minutes === 1 ? "minute" : "minutes"}`;
  const hours = Math.round(minutes / 60);
  return `about ${hours} ${hours === 1 ? "hour" : "hours"}`;
}

export const uploadShare = ({ size, loaded }: VideoUpload) =>
  size > 0 ? Math.min(100, Math.floor((loaded / size) * 100)) : 0;

/** "744.0 MB of 1.20 GB, about 4 minutes" */
export function uploadWords(upload: VideoUpload) {
  const { state, size, loaded } = upload;
  if (state === "FAILED") return "It was interrupted.";
  if (state === "DONE") return `${formatBytes(size)}, uploaded`;
  if (loaded >= size) return "Almost there";
  const left = timeLeft(upload);
  const done = `${formatBytes(loaded)} of ${formatBytes(size)}`;
  return left ? `${done}, ${left}` : done;
}
