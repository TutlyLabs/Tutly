const PATTERNS = {
  YOUTUBE:
    /(?:youtube\.com\/(?:[^/\n\s]+\/\S+\/|(?:v|e(?:mbed)?)\/|\S*?[?&]v=)|youtu\.be\/)([a-zA-Z0-9_-]{11})/,
  DRIVE: /\/file\/d\/([^/]+)/,
};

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
  if (!link || (type !== "YOUTUBE" && type !== "DRIVE")) return null;
  const id = PATTERNS[type].exec(link)?.[1];
  if (!id) return null;
  return {
    type,
    id,
    url:
      type === "DRIVE"
        ? `https://drive.google.com/file/d/${id}/view`
        : `https://www.youtube.com/watch?v=${id}`,
  };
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
