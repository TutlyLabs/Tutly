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

/** "1.2 GB" */
const roundSize = (size: number) =>
  formatBytes(size).replace(/(\.\d)0 /, "$1 ");

/** "744.0 MB of 1.20 GB, about 4 minutes" */
export function uploadWords(upload: VideoUpload) {
  const { state, size, loaded } = upload;
  if (state === "FAILED") return "It was interrupted.";
  if (state === "DONE") return `${formatBytes(size)}, uploaded`;
  if (loaded >= size) return "Almost there";
  if (loaded === 0) return roundSize(size);
  const left = timeLeft(upload);
  const done = `${formatBytes(loaded)} of ${formatBytes(size)}`;
  return left ? `${done}, ${left}` : done;
}

/** A recording that is not there yet, in the words of a list. */
export function waitingWords(
  upload: VideoUpload | null,
  status: "UPLOADING" | "PROCESSING" | "FAILED" | "READY",
) {
  if (upload?.state === "RUNNING") return `Uploading, ${uploadShare(upload)}%`;
  if (upload?.state === "FAILED") return "The upload was interrupted";
  if (status === "FAILED") return "It did not work";
  return status === "UPLOADING" && !upload ? "Uploading" : "Almost ready";
}
