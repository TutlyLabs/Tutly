import { recogniseLink } from "@tutly/utils/video-link";

export interface EmbeddedVideo {
  type: "YOUTUBE" | "DRIVE";
  id: string;
  /** The page of the video itself. */
  url: string;
}

export function embeddedVideo(
  link: string | null | undefined,
  type: string | null | undefined,
): EmbeddedVideo | null {
  const found = recogniseLink(link);
  if (found?.kind !== "YOUTUBE" && found?.kind !== "DRIVE") return null;
  if (found.kind !== type) return null;
  return { type: found.kind, id: found.id, url: found.url };
}

/** Where to watch a recording that cannot play here, such as one on Zoom. */
export function recordingPage(
  { videoLink, videoType }: { videoLink: string | null; videoType: string },
  meetingUrl: string | null,
) {
  const link = videoLink?.trim();
  // Live classes used to store their meeting link as the video.
  if (!link || videoType === "HLS" || link === meetingUrl?.trim()) return null;
  if (embeddedVideo(link, videoType) || !/^https?:\/\//i.test(link))
    return null;
  return link;
}
