import type { DayKey } from "./days";
import { dayKeyOf, daysBetween } from "./days";

/** Changing a value affects new awards only; stored awards keep theirs. */
export const POINTS = {
  classAttended: 10,
  submitted: 10,
  submittedLate: 6,
  qualityMax: 10,
  studyDayWritten: 3,
  studyDayClassOpen: 3,
  comeback: 10,
} as const;

export const POINT_LIMITS = {
  studyActiveSec: 10 * 60,
  studyPaidSec: 20 * 60,
  studyProofSec: 100,
  /** Typed text counts for this long a day, so slow pasting is not worth it. */
  typedSecPerDay: 10 * 60,
  studyPaidDaysPerWeek: 5,
  /** Old work is still open, so a pile of it must not decide a week. */
  handInsPerDay: 5,
  comebackAfterDays: 7,
  comebackEveryDays: 30,
  /** A later mark counts for the day the work was handed in. */
  markDelayDays: 14,
} as const;

/**
 * What earns points, for screens that explain it. Attendance is often uploaded
 * months later, so it adds to totals and streaks but nobody should expect it in
 * this week's league.
 */
export const WAYS_TO_EARN = [
  {
    kind: "ASSIGNMENT_SUBMITTED",
    points: POINTS.submitted,
    perDay: POINT_LIMITS.handInsPerDay,
    countsThisWeek: true,
  },
  {
    kind: "ASSIGNMENT_QUALITY",
    points: POINTS.qualityMax,
    perDay: null,
    countsThisWeek: true,
  },
  {
    kind: "STUDY",
    points: POINTS.studyDayWritten,
    perDay: 1,
    countsThisWeek: true,
  },
  {
    kind: "CLASS_ATTENDED",
    points: POINTS.classAttended,
    perDay: null,
    countsThisWeek: false,
  },
] as const;

/**
 * Work counts in full with or without a due date, and before it is marked. The
 * due date is a day, so work handed in at any time that day is not late.
 */
export function submissionPoints(
  submittedAt: Date,
  dueDate: Date | null,
): number {
  const isLate = !!dueDate && dayKeyOf(submittedAt) > dayKeyOf(dueDate);
  return isLate ? POINTS.submittedLate : POINTS.submitted;
}

/** The day a mark counts for, so that marking a pile of old work is no jump. */
export function markDayOf(mark: { submittedAt: Date; markedAt: Date }): DayKey {
  const [submitted, marked] = [
    dayKeyOf(mark.submittedAt),
    dayKeyOf(mark.markedAt),
  ];
  return daysBetween(submitted, marked) > POINT_LIMITS.markDelayDays
    ? submitted
    : marked;
}

export interface Mark {
  score: number;
  maxScore: number | null;
  source: string | null;
}

const DEFAULT_MAX_SCORE = 10;
/**
 * `Point.source` of marks given by a person or by our own test runner. Results
 * reported by the student's browser carry another source and never count.
 */
const TRUSTED_SOURCES = new Set([
  null,
  "manual_override",
  "runner-orchestrator",
]);

/** 0 to 1 for the best attempt; `null` while no attempt has a trusted mark. */
export function bestShare(attempts: readonly Mark[][]): number | null {
  const shares = attempts.flatMap((marks) => {
    const trusted = marks.filter((mark) => TRUSTED_SOURCES.has(mark.source));
    const possible = trusted.reduce(
      (total, mark) => total + (mark.maxScore ?? DEFAULT_MAX_SCORE),
      0,
    );
    if (possible <= 0) return [];
    const scored = trusted.reduce((total, mark) => total + mark.score, 0);
    return [Math.min(1, Math.max(0, scored / possible))];
  });
  return shares.length === 0 ? null : Math.max(...shares);
}

export const sharePoints = (share: number, max: number) =>
  Math.round(share * max);

/** 0 to 10 for the best attempt; `null` while no attempt has a trusted mark. */
export function qualityPoints(attempts: readonly Mark[][]): number | null {
  const share = bestShare(attempts);
  return share === null ? null : sharePoints(share, POINTS.qualityMax);
}
