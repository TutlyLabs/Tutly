import type { VideoStatus, VideoType } from "@tutly/db/browser";

import { isMeetingLink } from "./meeting-link";

/** Whether there is something to watch, and not only a link to the meeting. */
export const hasRecording = (
  cls: { classType: string; meetingUrl: string | null },
  video: {
    videoType: VideoType;
    videoLink: string | null;
    hlsPlaylistUrl: string | null;
    status: VideoStatus;
  },
) =>
  video.videoType === "HLS"
    ? video.status === "READY" && Boolean(video.hlsPlaylistUrl)
    : Boolean(video.videoLink?.trim()) && !isMeetingLink(cls, video.videoLink);
