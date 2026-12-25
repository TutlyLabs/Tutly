import type { VideoStatus, VideoType } from "@tutly/db/browser";
import { driveEmbed, recogniseLink } from "@tutly/utils/video-link";

import type { VideoAbilities } from "../../schemas/classroom";

export interface VideoFields {
  videoType: VideoType;
  videoLink: string | null;
  status: VideoStatus;
  hlsPlaylistUrl: string | null;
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
  const link = recogniseLink(video.videoLink);
  // Live classes keep their meeting link here, so only recordings count.
  if (!link || link.kind === "MEETING") return null;
  if (video.videoType === "ZOOM" && link.kind !== "ZOOM_RECORDING") return null;
  const { url: openUrl } = link;
  if (link.kind !== video.videoType)
    return { src: null, embedId: null, openUrl };
  return {
    src:
      link.kind === "DRIVE"
        ? driveEmbed(link)
        : `https://www.youtube.com/embed/${link.id}`,
    embedId: link.id,
    openUrl,
  };
}

/** The players that report a position. */
const HAS_POSITION: readonly VideoType[] = ["HLS", "YOUTUBE"];

export const reportsPosition = (video: VideoFields) =>
  HAS_POSITION.includes(video.videoType) && Boolean(playbackOf(video)?.src);

export function abilitiesOf(
  video: VideoFields & { duration: number | null },
): VideoAbilities {
  const canSeek = reportsPosition(video);
  return {
    resume: canSeek,
    // Drive's player reports nothing, but it can be loaded at a second.
    jumpToChapter: canSeek || Boolean(playbackOf(video)?.src),
    length: video.duration !== null && video.duration > 0,
  };
}
