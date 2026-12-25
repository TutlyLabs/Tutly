import type { VideoStatus, VideoType } from "@tutly/db/browser";

import type { VideoAbilities } from "../../schemas/classroom";

export interface VideoFields {
  videoType: VideoType;
  videoLink: string | null;
  status: VideoStatus;
  hlsPlaylistUrl: string | null;
}

const YOUTUBE_ID =
  /(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:\S*&)?v=|(?:embed|v|e|live|shorts)\/))([\w-]{11})(?![\w-])/i;
const DRIVE_ID =
  /(?:drive|docs)\.google\.com\/\S*?(?:\/d\/|[?&]id=)([\w-]{10,})/i;

/** Live classes keep their meeting link here, so only recordings count. */
const ZOOM_RECORDING = /\/rec(?:ording)?\//i;

function webAddress(link: string): string | null {
  try {
    const { protocol, href } = new URL(link);
    return protocol === "https:" || protocol === "http:" ? href : null;
  } catch {
    return null;
  }
}

export interface Playback {
  /** The playlist, or the page to embed. */
  src: string | null;
  embedId: string | null;
  openUrl: string | null;
}

/** `null` when there is nothing to show yet. */
export function playbackOf(video: VideoFields): Playback | null {
  if (video.videoType === "HLS") {
    return video.status === "READY" && video.hlsPlaylistUrl
      ? { src: video.hlsPlaylistUrl, embedId: null, openUrl: null }
      : null;
  }
  const link = video.videoLink?.trim() ?? "";
  const pattern = { YOUTUBE: YOUTUBE_ID, DRIVE: DRIVE_ID, ZOOM: null }[
    video.videoType
  ];
  const embedId = pattern?.exec(link)?.[1] ?? null;
  if (embedId) {
    return video.videoType === "DRIVE"
      ? {
          src: `https://drive.google.com/file/d/${embedId}/preview`,
          embedId,
          openUrl: `https://drive.google.com/file/d/${embedId}/view`,
        }
      : {
          src: `https://www.youtube.com/embed/${embedId}`,
          embedId,
          openUrl: `https://www.youtube.com/watch?v=${embedId}`,
        };
  }
  if (video.videoType === "ZOOM" && !ZOOM_RECORDING.test(link)) return null;
  const openUrl = webAddress(link);
  return openUrl ? { src: null, embedId: null, openUrl } : null;
}

/** The players that report a position and can jump to one. */
const HAS_POSITION: readonly VideoType[] = ["HLS", "YOUTUBE"];

export const reportsPosition = (video: VideoFields) =>
  HAS_POSITION.includes(video.videoType) && Boolean(playbackOf(video)?.src);

export function abilitiesOf(
  video: VideoFields & { duration: number | null },
): VideoAbilities {
  const canSeek = reportsPosition(video);
  return {
    resume: canSeek,
    jumpToChapter: canSeek,
    length: video.duration !== null && video.duration > 0,
  };
}
