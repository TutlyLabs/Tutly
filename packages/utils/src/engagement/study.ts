import { POINT_LIMITS, POINTS } from "./points";

/** Seconds of study on one day, by the kind of evidence behind them. */
export interface StudyTime {
  /** Notes and code the server compared; at most `typedSecPerDay` count. */
  writtenSec: number;
  /** A class page that was open and in use, which proves little by itself. */
  openSec: number;
  /** The focus timer ran while Tutly was in view. Never leads to points. */
  focusSec?: number;
}

/** What a figure mostly rests on: typed text, an open class, or the timer. */
export const STUDY_BASES = ["WRITTEN", "CLASS_OPEN", "FOCUS"] as const;
export type StudyBasis = (typeof STUDY_BASES)[number];

/**
 * What makes a day active through study, or `null` while it is not. An open class
 * is enough for a streak, which only compares people with themselves.
 */
export function activeStudy({
  writtenSec,
  openSec,
  focusSec = 0,
}: StudyTime): StudyBasis | null {
  const isEnough = (sec: number) => sec >= POINT_LIMITS.studyActiveSec;
  if (isEnough(writtenSec)) return "WRITTEN";
  if (isEnough(writtenSec + openSec)) return "CLASS_OPEN";
  // The timer may run beside an open class, so the two are not added up.
  return isEnough(writtenSec + focusSec) ? "FOCUS" : null;
}

/** An active day with own writing, which may lead to points. No timer counts. */
export const isProvenStudy = ({ writtenSec, openSec }: StudyTime): boolean =>
  activeStudy({ writtenSec, openSec }) !== null &&
  writtenSec >= POINT_LIMITS.studyProofSec;

export const studyPoints = (basis: StudyBasis): number =>
  ({
    WRITTEN: POINTS.studyDayWritten,
    CLASS_OPEN: POINTS.studyDayClassOpen,
    FOCUS: 0,
  })[basis];

/** Enough time and own notes for a class whose video cannot be measured. */
export const isClassStudied = (cls: {
  openSec: number;
  writtenSec: number;
}): boolean =>
  cls.openSec >= POINT_LIMITS.studyPaidSec &&
  cls.writtenSec >= POINT_LIMITS.studyProofSec;
