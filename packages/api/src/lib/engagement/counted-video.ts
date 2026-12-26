import type { VideoType } from "@tutly/db";

/**
 * Watching makes a day count where the video is the college's own: uploaded, or
 * on Drive. Anybody can leave a page with a YouTube video open.
 */
export const COUNTED_VIDEOS = ["HLS", "DRIVE"] as const satisfies VideoType[];

export const isCountedVideo = (type: VideoType): boolean =>
  COUNTED_VIDEOS.some((known) => known === type);
