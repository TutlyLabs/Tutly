import type { ClassType } from "@tutly/db/browser";

import type { Stage } from "../../schemas/classroom";
import type { VideoFields } from "./video";
import { playbackOf } from "./video";

export interface ClassTimes {
  type: ClassType;
  startTime: Date | null;
  endTime: Date | null;
}

/** For live classes saved without an end. */
export const ASSUMED_LIVE_MS = 2 * 60 * 60_000;

export function endOf({ startTime, endTime }: ClassTimes) {
  if (!startTime) return null;
  return endTime && endTime > startTime
    ? endTime
    : new Date(startTime.getTime() + ASSUMED_LIVE_MS);
}

function videoStage(video: VideoFields): Stage {
  if (playbackOf(video)) return "RECORDING";
  if (video.videoType !== "HLS") return "NO_VIDEO";
  return video.status === "FAILED" ? "FAILED" : "PROCESSING";
}

/** A live class turns into its recording once it has ended. */
export function stageOf(cls: ClassTimes, video: VideoFields, now: Date): Stage {
  const recording = videoStage(video);
  if (cls.type === "RECORDED") return recording;
  const end = endOf(cls);
  if (cls.startTime && end) {
    if (now < cls.startTime) return "UPCOMING";
    if (now < end) return "LIVE";
  }
  if (recording !== "NO_VIDEO") return recording;
  return end ? "ENDED_WITHOUT_RECORDING" : "NO_VIDEO";
}
