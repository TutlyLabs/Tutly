import type { Db, StudyDay, VideoType } from "@tutly/db";
import type { DayKey, StudyTime } from "@tutly/utils/engagement";
import {
  dayKeyOf,
  daysOfWeek,
  isClassStudied,
  isProvenStudy,
  POINT_LIMITS,
  studyPoints,
  weekKeyOfDay,
} from "@tutly/utils/engagement";

import type { Earned } from "./awards";
import type { Tx } from "./ledger";
import type { RecordedAct } from "./record-act";
import { hasRecording } from "../recording";
import { settleComeback } from "./comeback";
import { settle, withStudents } from "./ledger";
import { isInReach, reachOf } from "./reach";

/** Players that can report what they play. Other embeds tell us nothing. */
export const MEASURABLE = ["HLS", "YOUTUBE"] as const satisfies VideoType[];

const isMeasurable = (type: VideoType) =>
  MEASURABLE.some((known) => known === type);

/** YouTube allows no reward for watching, so there only notes and work count. */
const WATCHED_HERE: VideoType[] = ["HLS", "DRIVE"];

/** The basis of points for a class that was open while its notes were written. */
const openClassBasis = (classId: string) => `CLASS_OPEN:${classId}`;

/** Open pages report about once a minute. */
const MAX_REPORT_SEC = 120;
/** Writing notes takes time. */
const SEC_PER_CHARACTER = 0.5;
/**
 * Code is mostly thinking and trying, so a character stands for more time, and
 * a version for at most five minutes. Ten minutes take at least three versions.
 */
const SEC_PER_CODE_CHARACTER = 3;
const MAX_CODE_SEC = 5 * 60;

type ActOf<T extends RecordedAct["type"]> = Extract<RecordedAct, { type: T }>;

type Report = { evidence: "written"; seconds: number } | { evidence: "open" };

type Day = Pick<StudyDay, "lastStudiedAt" | "lastOpenAt" | "writtenSec">;

const secondsBetween = (from: Date, to: Date) =>
  Math.max(0, Math.floor((to.getTime() - from.getTime()) / 1000));

/**
 * Seconds a report may add: never more than the server's clock has moved since
 * the last one. Reports that arrive late or twice add nothing, and several
 * things done at once count once.
 */
export function creditOf(report: Report, last: Day | null, at: Date) {
  if (report.evidence === "open") {
    if (!last?.lastOpenAt) return 0;
    const passed = secondsBetween(last.lastOpenAt, at);
    // After a longer gap the page was not in use in between.
    return passed <= MAX_REPORT_SEC ? passed : 0;
  }
  const left = POINT_LIMITS.typedSecPerDay - (last?.writtenSec ?? 0);
  const claimed = Math.max(0, Math.floor(Math.min(report.seconds, left)));
  // The first save of a day has nothing to be measured against.
  const passed = last?.lastStudiedAt
    ? secondsBetween(last.lastStudiedAt, at)
    : POINT_LIMITS.studyProofSec;
  return Math.min(claimed, passed);
}

interface Learner {
  id: string;
  username: string;
  organizationId: string | null;
  /** Whether an open class may earn points in this course. */
  paysOpenClass: boolean;
}

/** The student, if they are in the course and points are on for it. */
async function learnerIn(
  db: Db,
  userId: string,
  courseId: string,
): Promise<Learner | null> {
  const student = await db.user.findFirst({
    where: {
      id: userId,
      role: "STUDENT",
      enrolledUsers: { some: { courseId } },
    },
    select: { id: true, username: true, organizationId: true },
  });
  if (!student) return null;
  const reach = await reachOf(db, student.organizationId, [
    "engagement.points",
    "engagement.classOpenPoints",
  ]);
  if (!isInReach(reach["engagement.points"], courseId)) return null;
  const paysOpenClass = isInReach(
    reach["engagement.classOpenPoints"],
    courseId,
  );
  return { ...student, paysOpenClass };
}

/** Free practice counts for the newest course that has points on. */
async function courseForPractice(
  db: Db,
  userId: string,
): Promise<string | null> {
  const student = await db.user.findUnique({
    where: { id: userId },
    select: {
      organizationId: true,
      enrolledUsers: {
        orderBy: { createdAt: "desc" },
        select: { courseId: true },
      },
    },
  });
  if (!student) return null;
  const { "engagement.points": reach } = await reachOf(
    db,
    student.organizationId,
    ["engagement.points"],
  );
  const found = student.enrolledUsers.find(
    ({ courseId }) => courseId && isInReach(reach, courseId),
  );
  return found?.courseId ?? null;
}

interface UnmeasuredClass {
  id: string;
  videoId: string;
}

const classWithVideo = (db: Db, classId: string) =>
  db.class.findUnique({
    where: { id: classId },
    select: {
      id: true,
      courseId: true,
      videoId: true,
      classType: true,
      meetingUrl: true,
      video: {
        select: {
          videoType: true,
          videoLink: true,
          hlsPlaylistUrl: true,
          status: true,
        },
      },
    },
  });

const unmeasuredClass = async (db: Db, classId: string) => {
  const cls = await classWithVideo(db, classId);
  return cls && !isMeasurable(cls.video.videoType) ? cls : null;
};

/** Notes and code, once the server has seen that they really changed. */
export async function settleSavedWork(
  db: Db,
  act: ActOf<"work.saved">,
  now: Date,
): Promise<Earned[]> {
  // Text of a class is a note, everything else is code.
  const isNote = act.classId !== undefined;
  const seconds = isNote
    ? act.changed * SEC_PER_CHARACTER
    : Math.min(act.changed * SEC_PER_CODE_CHARACTER, MAX_CODE_SEC);
  if (seconds < 1) return [];
  const courseId = act.courseId ?? (await courseForPractice(db, act.userId));
  const student = courseId && (await learnerIn(db, act.userId, courseId));
  if (!student) return [];
  const cls = act.classId ? await unmeasuredClass(db, act.classId) : null;
  const open = cls?.courseId === courseId ? cls : null;
  const written = { evidence: "written" as const, seconds };
  return study(db, student, courseId, open, written, act, now);
}

/**
 * A class with a recording on Tutly or Drive that is open and in use. It counts
 * for the day and earns nothing by itself. Where the player can be measured, the time is not kept per class.
 */
export async function settleOpenClass(
  db: Db,
  act: ActOf<"class.open">,
  now: Date,
): Promise<Earned[]> {
  const { userId, classId } = act;
  const cls = await classWithVideo(db, classId);
  if (!cls?.courseId || !hasRecording(cls, cls.video)) return [];
  if (!WATCHED_HERE.includes(cls.video.videoType)) return [];
  const student = await learnerIn(db, userId, cls.courseId);
  if (!student) return [];
  const unmeasured = isMeasurable(cls.video.videoType) ? null : cls;
  const open = { evidence: "open" as const };
  return study(db, student, cls.courseId, unmeasured, open, act, now);
}

const COLUMNS = { written: "writtenSec", open: "openSec" } as const;

async function study(
  db: Db,
  { id: userId, username, organizationId, paysOpenClass }: Learner,
  courseId: string,
  /** Set for a class whose video cannot be measured. */
  cls: UnmeasuredClass | null,
  report: Report,
  { at }: { at: Date },
  now: Date,
): Promise<Earned[]> {
  const day = dayKeyOf(at);
  const { hasEarned, isNewStep } = await withStudents(
    db,
    [userId],
    async (tx) => {
      const stored = await tx.studyDay.findUnique({
        where: { userId_day: { userId, day } },
      });
      const added = creditOf(report, stored, at);
      const clock = report.evidence === "open" ? "lastOpenAt" : "lastStudiedAt";
      const last = stored?.[clock];
      const time: StudyTime = {
        writtenSec: stored?.writtenSec ?? 0,
        openSec: stored?.openSec ?? 0,
      };
      const wasProven = isProvenStudy(time);
      time[COLUMNS[report.evidence]] += added;
      const data = { ...time, [clock]: last && last > at ? last : at };
      await tx.studyDay.upsert({
        where: { userId_day: { userId, day } },
        create: { userId, day, ...data },
        update: data,
      });

      const isNewStep = !wasProven && isProvenStudy(time);

      const isStudied =
        cls !== null &&
        isClassStudied(
          await addToClass(tx, userId, cls.videoId, report, added),
        );
      const paid =
        time.writtenSec >= POINT_LIMITS.typedSecPerDay
          ? "WRITTEN"
          : isStudied && paysOpenClass
            ? "CLASS_OPEN"
            : null;
      const basis = paid === "CLASS_OPEN" ? openClassBasis(cls!.id) : paid;
      const claim = {
        userId,
        courseId,
        kind: "STUDY" as const,
        refId: day,
        points: paid ? studyPoints(paid) : 0,
        basis,
        day,
        correction: "",
      };
      const mayEarn = basis && (await isFreeToEarn(tx, userId, day, basis));
      const changed = mayEarn
        ? await settle(tx, [claim], now)
        : new Set<string>();
      return { hasEarned: changed.size > 0, isNewStep };
    },
  );

  const earned = hasEarned ? [{ organizationId, userIds: [userId] }] : [];
  if (!isNewStep) return earned;
  const step = { username, courseId, day, now };
  return [...earned, ...(await settleComeback(db, step))];
}

/** Adds up over days, so two short sessions with one class count together. */
async function addToClass(
  tx: Tx,
  userId: string,
  videoId: string,
  report: Report,
  added: number,
) {
  const openSec = report.evidence === "open" ? added : 0;
  const writtenSec =
    report.evidence === "written" ? Math.floor(report.seconds) : 0;
  return tx.videoProgress.upsert({
    where: { userId_videoId: { userId, videoId } },
    // Nothing has been played, so there is no position to go back to.
    create: { userId, videoId, positionSec: 0, openSec, writtenSec },
    update: {
      openSec: { increment: openSec },
      writtenSec: { increment: writtenSec },
    },
    select: { openSec: true, writtenSec: true },
  });
}

/**
 * Study earns once a day and on a few days a week. An open class earns once for
 * good.
 */
async function isFreeToEarn(
  tx: Tx,
  userId: string,
  day: DayKey,
  basis: string,
): Promise<boolean> {
  const rows = await tx.pointEvent.findMany({
    where: {
      userId,
      kind: "STUDY",
      OR: [{ refId: { in: daysOfWeek(weekKeyOfDay(day)) } }, { basis }],
    },
    select: { refId: true, basis: true },
  });
  if (rows.some((row) => row.refId === day)) return false;
  if (basis !== "WRITTEN" && rows.some((row) => row.basis === basis))
    return false;
  const week = weekKeyOfDay(day);
  const otherDays = rows
    .map((row) => row.refId)
    .filter((other) => other !== day && weekKeyOfDay(other) === week);
  return new Set(otherDays).size < POINT_LIMITS.studyPaidDaysPerWeek;
}

/** What the class page shows about a class whose video cannot be measured. */
export async function classStudyOf(db: Db, userId: string, classId: string) {
  const cls = await unmeasuredClass(db, classId);
  if (!cls) return null;
  const [stored, paid] = await Promise.all([
    db.videoProgress.findUnique({
      where: { userId_videoId: { userId, videoId: cls.videoId } },
      select: { openSec: true, writtenSec: true },
    }),
    db.pointEvent.count({
      where: { userId, kind: "STUDY", basis: openClassBasis(classId) },
    }),
  ]);
  return {
    openSec: stored?.openSec ?? 0,
    writtenSec: stored?.writtenSec ?? 0,
    neededOpenSec: POINT_LIMITS.studyPaidSec,
    neededWrittenSec: POINT_LIMITS.studyProofSec,
    hasEarned: paid > 0,
  };
}
