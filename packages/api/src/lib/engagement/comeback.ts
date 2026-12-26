import type { Db, PointEventKind } from "@tutly/db";
import type { DayKey } from "@tutly/utils/engagement";
import {
  addDays,
  dayKeyOf,
  daysBetween,
  POINT_LIMITS,
  POINTS,
  startOfDay,
} from "@tutly/utils/engagement";

import type { ActiveDay } from "./activity";
import type { Earned } from "./awards";
import type { Tx } from "./ledger";
import type { Calendar } from "./streak";
import { activeDaysOf } from "./activity";
import { claimKey, heldAwards, settle, withStudents } from "./ledger";
import { isInReach, reachOf } from "./reach";
import { calendarOf } from "./streak";
import { MEASURABLE } from "./study";

/**
 * Finishing one of these ends the break and earns the bonus. Study counts only
 * with own writing, because the bonus counts in the league.
 */
const STEPS = [
  "ASSIGNMENT_SUBMITTED",
  "STUDY",
] as const satisfies PointEventKind[];

const { comebackAfterDays, comebackEveryDays } = POINT_LIMITS;
/** Classes and work older than this are no longer worth suggesting. */
const MAX_AGE_DAYS = 30;

export interface Return {
  /** Last active day before the break. */
  lastActiveDay: DayKey;
  returnedOn: DayKey;
}

/**
 * The break a student is coming back from, if any. Holidays and weeks without
 * classes are not time away. A student who is not active yet today is returning today; the
 * offer then stays for a week.
 */
export function returnOf({
  activeDays,
  calendar,
  today,
}: {
  activeDays: readonly DayKey[];
  calendar: Calendar;
  today: DayKey;
}): Return | null {
  const past = activeDays.filter((day) => day < today);
  const candidates = [
    today,
    ...past.filter((day) => daysBetween(day, today) < comebackAfterDays),
  ];
  for (const returnedOn of candidates) {
    const lastActiveDay = past.filter((day) => day < returnedOn).slice(-1)[0];
    if (!lastActiveDay) continue;
    let missed = 0;
    for (
      let day = addDays(lastActiveDay, 1);
      day < returnedOn && missed < comebackAfterDays;
      day = addDays(day, 1)
    ) {
      if (calendar(day) === null) missed += 1;
    }
    if (missed >= comebackAfterDays) return { lastActiveDay, returnedOn };
  }
  return null;
}

async function bonusDaysOf(db: Pick<Tx, "pointEvent">, userId: string) {
  const held = await db.pointEvent.groupBy({
    by: ["refId"],
    where: { userId, kind: "COMEBACK" },
    _sum: { points: true },
  });
  return held
    .filter((row) => (row._sum.points ?? 0) > 0)
    .map((row): DayKey => row.refId);
}

const isBonusFree = (bonusDays: readonly DayKey[], day: DayKey) =>
  bonusDays.every(
    (other) => Math.abs(daysBetween(other, day)) >= comebackEveryDays,
  );

/** Whether a step was finished from one day until before another. */
const hasStep = (
  days: readonly ActiveDay[],
  from: DayKey,
  before: DayKey,
  steps: readonly PointEventKind[] = STEPS,
) =>
  days.some(
    ({ day, kinds, hasProvenStudy }) =>
      day >= from &&
      day < before &&
      kinds.some(
        (kind) => steps.includes(kind) && (kind !== "STUDY" || hasProvenStudy),
      ),
  );

/**
 * The bonus for the first step after a break, once every 30 days. Also takes a
 * bonus back when nothing is left of the day that earned it.
 */
export async function settleComeback(
  db: Db,
  {
    username,
    courseId,
    day,
    now,
  }: { username: string; courseId: string | null; day: DayKey; now: Date },
): Promise<Earned[]> {
  const student = await db.user.findFirst({
    where: { username, role: "STUDENT" },
    select: { id: true, username: true, organizationId: true },
  });
  if (!student) return [];
  const { id: userId, organizationId } = student;
  const reach = await reachOf(db, organizationId, [
    "engagement.points",
    "engagement.comeback",
  ]);
  if (!Object.values(reach).every((one) => isInReach(one, courseId))) return [];
  const { calendar } = await calendarOf(db, student, day);

  const isEarned = (days: ActiveDay[], bonusDays: readonly DayKey[]) => {
    if (!isBonusFree(bonusDays, day)) return false;
    if (!hasStep(days, day, addDays(day, 1))) return false;
    const activeDays = days.map((one) => one.day);
    const returned = returnOf({ activeDays, calendar, today: day });
    return !!returned && !hasStep(days, returned.returnedOn, day);
  };

  const changed = await withStudents(db, [userId], async (tx) => {
    const bonusDays = await bonusDaysOf(tx, userId);
    const days = await activeDaysOf(tx, userId, dayKeyOf(now));
    const emptied = bonusDays.filter(
      (bonusDay) => !days.some((one) => one.day === bonusDay),
    );
    const isNew = !bonusDays.includes(day) && isEarned(days, bonusDays);
    const claim = {
      userId,
      courseId,
      kind: "COMEBACK" as const,
      day,
      correction: "The work behind this bonus was removed",
    };
    const claims = [
      ...emptied.map((refId) => ({ ...claim, refId, points: 0, basis: null })),
      ...(isNew
        ? [
            {
              ...claim,
              refId: day,
              points: POINTS.comeback,
              basis: "RETURNED",
            },
          ]
        : []),
    ];
    return settle(tx, claims, now);
  });
  return changed.size > 0 ? [{ organizationId, userIds: [userId] }] : [];
}

export interface ComebackStep {
  kind: "RECORDING" | "ASSIGNMENT";
  courseId: string;
  refId: string;
  title: string;
  dueAt: Date | null;
  isDone: boolean;
}

export async function comebackPlan(
  db: Db,
  student: { id: string; username: string; organizationId: string | null },
  courseIds: readonly string[],
  now: Date,
): Promise<{
  lastActiveDay: DayKey;
  bonusPoints: number;
  steps: ComebackStep[];
} | null> {
  const today = dayKeyOf(now);
  const userId = student.id;
  const [days, { calendar }] = await Promise.all([
    activeDaysOf(db, userId, today),
    calendarOf(db, student, today),
  ]);
  const activeDays = days.map((one) => one.day);
  const returned = returnOf({ activeDays, calendar, today });
  if (!returned) return null;
  if (hasStep(days, returned.returnedOn, today)) return null;

  const [bonusDays, ...steps] = await Promise.all([
    bonusDaysOf(db, userId),
    recordingStep(db, student, courseIds, now, days),
    assignmentStep(db, student, courseIds, today),
  ]);
  const found = steps.filter((step) => step !== null);
  if (found.length === 0) return null;
  const isPaid = isBonusFree(
    bonusDays.filter((day) => day !== today),
    today,
  );
  return {
    lastActiveDay: returned.lastActiveDay,
    bonusPoints: isPaid ? POINTS.comeback : 0,
    steps: found,
  };
}

type Student = { id: string; username: string; organizationId: string | null };

/** What was finished today stays on the list until midnight. */
async function finishedToday(
  db: Db,
  userId: string,
  kind: PointEventKind,
  today: DayKey,
): Promise<string | null> {
  const rows = await db.pointEvent.findMany({
    where: { userId, kind, day: today, revision: 0 },
    orderBy: { createdAt: "asc" },
    select: { refId: true },
  });
  if (rows.length === 0) return null;
  const keys = rows.map(({ refId }) => ({ userId, kind, refId }));
  const held = await heldAwards(db, keys);
  const kept = keys.find((key) => (held.get(claimKey(key))?.points ?? 0) > 0);
  return kept?.refId ?? null;
}

async function recordingStep(
  db: Db,
  student: Student,
  courseIds: readonly string[],
  now: Date,
  days: readonly ActiveDay[],
): Promise<ComebackStep | null> {
  const select = { id: true, title: true, courseId: true } as const;
  const today = dayKeyOf(now);
  const hasStudied = hasStep(days, today, addDays(today, 1), ["STUDY"]);
  const since = startOfDay(addDays(today, -MAX_AGE_DAYS));
  const missed = (
    await db.class.findMany({
      where: {
        courseId: { in: [...courseIds] },
        OR: [
          { startTime: { gte: since, lte: now } },
          { startTime: null, createdAt: { gte: since } },
        ],
        Attendence: { none: { username: student.username, attended: true } },
        video: {
          status: "READY",
          // Watching earns nothing yet where the player could measure it.
          videoType: { notIn: [...MEASURABLE] },
          OR: [
            { hlsPlaylistUrl: { not: null } },
            { videoLink: { not: null, notIn: [""] } },
          ],
        },
      },
      select: { ...select, startTime: true, createdAt: true },
    })
  ).sort(
    (a, b) =>
      (b.startTime ?? b.createdAt).getTime() -
      (a.startTime ?? a.createdAt).getTime(),
  )[0];
  if (!missed?.courseId) return null;
  return {
    kind: "RECORDING",
    courseId: missed.courseId,
    refId: missed.id,
    title: missed.title,
    dueAt: null,
    isDone: hasStudied,
  };
}

async function assignmentStep(
  db: Db,
  student: Student,
  courseIds: readonly string[],
  today: DayKey,
): Promise<ComebackStep | null> {
  const select = {
    id: true,
    title: true,
    dueDate: true,
    courseId: true,
    class: { select: { courseId: true } },
  } as const;
  const doneId = await finishedToday(
    db,
    student.id,
    "ASSIGNMENT_SUBMITTED",
    today,
  );
  const inCourses = { courseId: { in: [...courseIds] } };
  const work = await db.attachment.findFirst({
    where: doneId
      ? { id: doneId }
      : {
          attachmentType: "ASSIGNMENT",
          AND: [
            { OR: [inCourses, { courseId: null, class: inCourses }] },
            {
              OR: [
                { dueDate: { gte: startOfDay(today) } },
                {
                  dueDate: null,
                  createdAt: {
                    gte: startOfDay(addDays(today, -MAX_AGE_DAYS)),
                  },
                },
              ],
            },
          ],
          submissions: {
            none: {
              status: "SUBMITTED",
              enrolledUser: { username: student.username },
            },
          },
        },
    orderBy: [
      { dueDate: { sort: "asc", nulls: "last" } },
      { createdAt: "desc" },
      { id: "asc" },
    ],
    select,
  });
  const courseId = work?.courseId ?? work?.class?.courseId;
  if (!work || !courseId) return null;
  return {
    kind: "ASSIGNMENT",
    courseId,
    refId: work.id,
    title: work.title,
    dueAt: work.dueDate,
    isDone: !!doneId,
  };
}
