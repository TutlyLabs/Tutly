import { POINT_LIMITS, POINTS } from "./points";

/** Seconds of study on one day, by the kind of evidence behind them. */
export interface StudyTime {
  /** Notes and code the server compared; at most `typedSecPerDay` count. */
  writtenSec: number;
  /** A class page that was open and in use, which proves little by itself. */
  openSec: number;
}

/** What a figure mostly rests on: typed text, or an open class. */
export const STUDY_BASES = ["WRITTEN", "CLASS_OPEN"] as const;
export type StudyBasis = (typeof STUDY_BASES)[number];

/**
 * What makes a day active through study, or `null` while it is not. An open class
 * is enough for a streak, which only compares people with themselves.
 */
export function activeStudy({
  writtenSec,
  openSec,
}: StudyTime): StudyBasis | null {
  if (writtenSec >= POINT_LIMITS.studyActiveSec) return "WRITTEN";
  return writtenSec + openSec >= POINT_LIMITS.studyActiveSec
    ? "CLASS_OPEN"
    : null;
}

/** An active day with own writing, which may lead to points. */
export const isProvenStudy = (time: StudyTime): boolean =>
  activeStudy(time) !== null && time.writtenSec >= POINT_LIMITS.studyProofSec;

export const studyPoints = (basis: StudyBasis): number =>
  ({
    WRITTEN: POINTS.studyDayWritten,
    CLASS_OPEN: POINTS.studyDayClassOpen,
  })[basis];

/** Enough time and own notes for a class whose video cannot be measured. */
export const isClassStudied = (cls: {
  openSec: number;
  writtenSec: number;
}): boolean =>
  cls.openSec >= POINT_LIMITS.studyPaidSec &&
  cls.writtenSec >= POINT_LIMITS.studyProofSec;
