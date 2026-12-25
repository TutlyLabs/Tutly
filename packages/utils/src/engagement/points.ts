import type { DayKey } from "./days";
import { dayKeyOf, daysBetween } from "./days";

/** Changing a value affects new awards only; stored awards keep theirs. */
export const POINTS = {
  classAttended: 10,
  classCaughtUp: 8,
  submittedOnTime: 10,
  submittedLate: 6,
  qualityMax: 10,
  studyDay: 5,
  studyDayClassOpen: 3,
  answerAccepted: 5,
  comeback: 10,
} as const;

export const POINT_LIMITS = {
  catchUpShare: 0.8,
  catchUpDays: 7,
  studyActiveSec: 10 * 60,
  studyPaidSec: 20 * 60,
  studyProofSec: 100,
  studyPaidDaysPerWeek: 5,
  acceptedAnswersPerWeek: 2,
  /** Same asker and same answerer. */
  acceptedAnswersPerPairPerWeek: 1,
  comebackAfterDays: 7,
  comebackEveryDays: 30,
} as const;

/** The due date is a day, so work handed in at any time that day is on time. */
export function submissionPoints(
  submittedAt: Date,
  dueDate: Date | null,
): number {
  const onTime = !dueDate || dayKeyOf(submittedAt) <= dayKeyOf(dueDate);
  return onTime ? POINTS.submittedOnTime : POINTS.submittedLate;
}

export interface Mark {
  score: number;
  maxScore: number | null;
  source: string | null;
}

const DEFAULT_MAX_SCORE = 10;
/** `Point.source` of results reported by the student's own browser. */
const SELF_REPORTED = "tests";

/** 0 to 10 for the best attempt; `null` while no attempt has a trusted mark. */
export function qualityPoints(attempts: readonly Mark[][]): number | null {
  const shares = attempts.flatMap((marks) => {
    const trusted = marks.filter((mark) => mark.source !== SELF_REPORTED);
    const possible = trusted.reduce(
      (total, mark) => total + (mark.maxScore ?? DEFAULT_MAX_SCORE),
      0,
    );
    if (possible <= 0) return [];
    const scored = trusted.reduce((total, mark) => total + mark.score, 0);
    return [Math.min(1, Math.max(0, scored / possible))];
  });
  if (shares.length === 0) return null;
  return Math.round(Math.max(...shares) * POINTS.qualityMax);
}

/** Watched enough of a missed class soon enough after it. */
export function hasCaughtUp(watch: {
  watchedSec: number;
  durationSec: number;
  classDay: DayKey;
  day: DayKey;
}): boolean {
  if (watch.durationSec <= 0) return false;
  const age = daysBetween(watch.classDay, watch.day);
  return (
    age >= 0 &&
    age <= POINT_LIMITS.catchUpDays &&
    watch.watchedSec >= watch.durationSec * POINT_LIMITS.catchUpShare
  );
}
