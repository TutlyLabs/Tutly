import type { VideoType } from "@tutly/db";

import { classNumbers } from "./class-numbers";

/** Rules shared by the pages a student sees: class order, numbers and marks. */

interface ClassRow {
  id: string;
  title: string;
  courseId: string | null;
  classType: "LIVE" | "RECORDED";
  startTime: Date | null;
  endTime: Date | null;
  meetingUrl: string | null;
  createdAt: Date;
  video: {
    videoLink: string | null;
    hlsPlaylistUrl: string | null;
    status: string;
    videoType: VideoType;
  };
}

export const CLASS_FIELDS = {
  id: true,
  title: true,
  courseId: true,
  classType: true,
  startTime: true,
  endTime: true,
  meetingUrl: true,
  createdAt: true,
  video: {
    select: {
      videoLink: true,
      hlsPlaylistUrl: true,
      status: true,
      videoType: true,
    },
  },
} as const;

/** Past classes, newest first, a running one on top, with their numbers. */
export function orderClasses<T extends ClassRow>(rows: T[], now: Date) {
  const dated = rows
    .map(
      ({
        video,
        startTime,
        endTime,
        meetingUrl,
        createdAt,
        classType,
        ...item
      }) => {
        const recorded = classType === "RECORDED";
        const date = (!recorded && startTime) || createdAt;
        return {
          ...item,
          recorded,
          date,
          live:
            !recorded &&
            !!startTime &&
            !!endTime &&
            startTime <= now &&
            now <= endTime,
          hasVideo:
            video.status === "READY" &&
            // Live classes used to store their meeting link as the video.
            (!!video.hlsPlaylistUrl ||
              (!!video.videoLink && video.videoLink !== meetingUrl)),
          videoType: video.videoType,
        };
      },
    )
    .sort((a, b) => a.date.getTime() - b.date.getTime());

  const numbers = classNumbers(dated);
  const numbered = dated.map((item) => ({
    ...item,
    number: numbers.get(item.id) ?? null,
  }));
  const past = numbered
    .filter((item) => item.date <= now)
    .reverse()
    .sort((a, b) => Number(b.live) - Number(a.live));
  const coming = numbered.filter((item) => item.date > now);
  return { past, coming };
}

export const POINT_FIELDS = {
  category: true,
  feedback: true,
  score: true,
  maxScore: true,
  source: true,
  updatedAt: true,
} as const;

interface Point {
  category: string;
  score: number;
  maxScore: number | null;
}

/** The marking forms give 0 to 10 per part without storing it. Tests store it. */
export const FORM_MAX = 10;

export function addMarks(points: Point[]) {
  const limits = points.map(({ category, score, maxScore }) => {
    if (maxScore) return maxScore;
    return category !== "TESTS" && score <= FORM_MAX ? FORM_MAX : null;
  });
  return {
    score: points.reduce((sum, point) => sum + point.score, 0),
    maxScore: limits.every((max) => max !== null)
      ? limits.reduce((sum, max) => sum + max, 0)
      : null,
  };
}

interface Attempt {
  status: string;
  points: (Point & { source?: string | null })[];
  review?: { status: string } | null;
}

/**
 * The tests gave points, but some failed, so a person still looks at it. Must
 * agree with `IS_MARKED`.
 */
export const isLeftToMentor = ({
  points,
  review,
}: Pick<Attempt, "points" | "review">) =>
  review?.status === "NEEDS_REVIEW" &&
  points.every(({ category }) => category === "TESTS");

export type WorkStatus =
  | { kind: "todo"; started: boolean }
  | { kind: "waiting" }
  | { kind: "marked"; score: number; maxScore: number | null };

/** Where one assignment stands. Of several attempts the best mark counts. */
export function workStatus(attempts: Attempt[]): WorkStatus {
  const handedIn = attempts.filter(({ status }) => status === "SUBMITTED");
  if (handedIn.length === 0) {
    return { kind: "todo", started: attempts.length > 0 };
  }
  const [best] = handedIn
    .filter((attempt) => attempt.points.length > 0 && !isLeftToMentor(attempt))
    .map(({ points }) => addMarks(points))
    .sort((a, b) => b.score - a.score);
  return best ? { kind: "marked", ...best } : { kind: "waiting" };
}

/** The average of all marks with a known limit, out of 10. */
export function averageMark(all: WorkStatus[]) {
  const shares = all.flatMap((item) =>
    item.kind === "marked" && item.maxScore ? [item.score / item.maxScore] : [],
  );
  if (shares.length === 0) return null;
  const mean = shares.reduce((sum, share) => sum + share, 0) / shares.length;
  return Math.round(mean * 100) / 10;
}
