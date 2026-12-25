export type VideoSource = "HLS" | "DRIVE" | "YOUTUBE" | "ZOOM";

const EMBEDS: Partial<Record<VideoSource, RegExp>> = {
  YOUTUBE:
    /(?:youtube\.com\/(?:[^/\n\s]+\/\S+\/|(?:v|e(?:mbed)?)\/|\S*?[?&]v=)|youtu\.be\/)([a-zA-Z0-9_-]{11})/,
  DRIVE: /\/file\/d\/([^/]+)/,
};

export const canPlayLink = (source: VideoSource, link: string) =>
  EMBEDS[source]?.test(link) ?? false;

interface StoredVideo {
  videoType: VideoSource;
  videoLink: string | null;
}

/**
 * What the recording fields start with. Live classes used to store their
 * meeting link as the video; that is not a recording.
 */
export function storedRecording(
  video: StoredVideo | null | undefined,
  meetingUrl: string | null | undefined,
): { source: VideoSource; link: string } {
  if (video?.videoType === "HLS") return { source: "HLS", link: "" };
  const link = video?.videoLink?.trim() ?? "";
  if (!video || !link || link === meetingUrl?.trim())
    return { source: "DRIVE", link: "" };
  return { source: video.videoType, link };
}

/** A live class takes a recording from its start on. */
export function takesRecording(
  { startTime, hasRecording }: { startTime: string; hasRecording: boolean },
  now = new Date(),
) {
  return hasRecording || (!!startTime && new Date(startTime) <= now);
}

/** The video part of the request. A live class may have no recording yet. */
export function recordingInput({
  isLive,
  source,
  link,
  uploadedId,
  hasUpload,
}: {
  isLive: boolean;
  source: VideoSource;
  link: string;
  uploadedId: string | null;
  /** The class already plays an uploaded video. */
  hasUpload: boolean;
}): { videoType: VideoSource; videoLink: string | null; videoId?: string } {
  if (source !== "HLS")
    return { videoType: source, videoLink: link.trim() || null };
  if (isLive && !uploadedId && !hasUpload)
    return { videoType: "DRIVE", videoLink: null };
  return {
    videoType: "HLS",
    videoLink: null,
    videoId: uploadedId ?? undefined,
  };
}

/** A `datetime-local` value has no zone, so the server cannot read it alone. */
export const toInstant = (local: string) => new Date(local).toISOString();
