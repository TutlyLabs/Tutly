import { z } from "zod";

import type { Db } from "@tutly/db";
import type { DayKey, Pace, WeekKey } from "@tutly/utils/engagement";
import {
  activeStudy,
  addDays,
  dayKeyOf,
  daysOfWeek,
  DEFAULT_PACE,
  PACES,
  POINT_LIMITS,
  weekKeyOf,
  weekKeyOfDay,
  weekTarget,
} from "@tutly/utils/engagement";

import type { Tx } from "./ledger";
import { activeDaysOf } from "./activity";
import { COUNTED_VIDEOS } from "./counted-video";
import { withStudents } from "./ledger";

export type Protection = "HOLIDAY" | "NO_CLASSES" | "NOT_ENROLLED";

/** Why a day does not count against a student, if it does not. */
export type Calendar = (day: DayKey) => Protection | null;

const paceChoiceSchema = z.object({ fromWeek: z.string(), pace: z.number() });

export type PaceChoice = z.infer<typeof paceChoiceSchema>;

export function paceOf(choices: readonly PaceChoice[], week: WeekKey): Pace {
  const chosen = choices
    .filter((choice) => choice.fromWeek <= week)
    .sort((a, b) => a.fromWeek.localeCompare(b.fromWeek))
    .slice(-1)[0]?.pace;
  return PACES.find((pace) => pace === chosen) ?? DEFAULT_PACE;
}

export interface Streak {
  run: number;
  /** Weeks of this run with an active day. A free week is not counted. */
  runWeeks: number;
  bestRun: number;
  bestRunWeeks: number;
  week: {
    weekKey: WeekKey;
    target: number;
    activeDays: number;
    days: { day: DayKey; isActive: boolean; protectedBy: Protection | null }[];
  };
}

/**
 * Counts active days in unbroken weeks. A run only ends when a week closes
 * below its target, so it is worked out from the stored days on every read and
 * a late record can restore it.
 */
export function streakOf({
  activeDays,
  paces,
  calendar,
  today,
}: {
  /** Oldest first. */
  activeDays: readonly DayKey[];
  paces: readonly PaceChoice[];
  calendar: Calendar;
  today: DayKey;
}): Streak {
  const thisWeek = weekKeyOfDay(today);
  const byWeek = new Map<WeekKey, DayKey[]>();
  for (const day of activeDays) {
    const week = weekKeyOfDay(day);
    byWeek.set(week, [...(byWeek.get(week) ?? []), day]);
  }
  // Days before a run began cannot count against it.
  const targetOf = (week: WeekKey, startedOn: DayKey) => {
    const open = daysOfWeek(week).filter(
      (day) => day >= startedOn && calendar(day) === null,
    ).length;
    return weekTarget(paceOf(paces, week), open);
  };

  let run = 0;
  let runWeeks = 0;
  let bestRun = 0;
  let bestRunWeeks = 0;
  let target = targetOf(thisWeek, today);
  const first = activeDays[0];
  for (
    let week = first ? weekKeyOfDay(first) : addDays(thisWeek, 7);
    week <= thisWeek;
    week = addDays(week, 7)
  ) {
    const active = byWeek.get(week) ?? [];
    const startedOn = run > 0 ? week : active[0];
    if (!startedOn) continue;
    run += active.length;
    if (active.length > 0) runWeeks += 1;
    bestRun = Math.max(bestRun, run);
    bestRunWeeks = Math.max(bestRunWeeks, runWeeks);
    const needed = targetOf(week, startedOn);
    if (week === thisWeek) target = needed;
    else if (active.length < needed) run = runWeeks = 0;
  }

  const activeThisWeek = byWeek.get(thisWeek) ?? [];
  return {
    run,
    runWeeks,
    bestRun,
    bestRunWeeks,
    week: {
      weekKey: thisWeek,
      target,
      activeDays: activeThisWeek.length,
      days: daysOfWeek(thisWeek).map((day) => ({
        day,
        isActive: activeThisWeek.includes(day),
        protectedBy: calendar(day),
      })),
    },
  };
}

interface Span {
  from: DayKey;
  to: DayKey | null;
}

const covers = ({ from, to }: Span, day: DayKey) =>
  day >= from && (to === null || day <= to);

/**
 * Days that do not count against a student: holidays, and finished weeks
 * without a class in any of their courses. The current week may still get one.
 */
export async function calendarOf(
  db: Pick<Tx, "enrolledUsers" | "holidays" | "$queryRaw">,
  student: { username: string; organizationId: string | null },
  today: DayKey,
): Promise<{ calendar: Calendar; hasClassesNow: boolean }> {
  const enrolments = await db.enrolledUsers.findMany({
    where: { username: student.username },
    select: {
      courseId: true,
      startDate: true,
      endDate: true,
      course: { select: { startDate: true, endDate: true } },
    },
  });
  const courseIds = enrolments.flatMap((one) => one.courseId ?? []);
  const [holidays, taught] = await Promise.all([
    db.holidays.findMany({
      where: {
        OR: [
          { organizationId: null, courseId: null },
          { courseId: { in: courseIds } },
          ...(student.organizationId
            ? [{ organizationId: student.organizationId, courseId: null }]
            : []),
        ],
      },
      select: { startDate: true, endDate: true },
    }),
    db.$queryRaw<{ week: WeekKey }[]>`
      select distinct to_char(date_trunc('week',
        coalesce("startTime", "createdAt") + interval '330 minutes'
      ), 'YYYY-MM-DD') as week
      from "Class" where "courseId" = any(${courseIds}::text[])`,
  ]);
  const weeksWithClasses = new Set(taught.map((row) => row.week));
  const thisWeek = weekKeyOfDay(today);

  const enrolled = enrolments.map((one): Span => {
    const starts = [one.startDate, one.course?.startDate ?? one.startDate];
    const ends = [one.endDate, one.course?.endDate]
      .flatMap((date) => (date ? [dayKeyOf(date)] : []))
      .sort();
    return {
      from: starts.map(dayKeyOf).sort().slice(-1)[0]!,
      to: ends[0] ?? null,
    };
  });
  const free = holidays.map(({ startDate, endDate }) => ({
    from: dayKeyOf(startDate),
    to: dayKeyOf(endDate),
  }));

  const calendar: Calendar = (day) => {
    if (!enrolled.some((span) => covers(span, day))) return "NOT_ENROLLED";
    if (free.some((span) => covers(span, day))) return "HOLIDAY";
    const week = weekKeyOfDay(day);
    return week < thisWeek && !weeksWithClasses.has(week) ? "NO_CLASSES" : null;
  };
  return { calendar, hasClassesNow: weeksWithClasses.has(thisWeek) };
}

type StreakDb = Pick<
  Tx,
  "studyDay" | "enrolledUsers" | "holidays" | "profile" | "class" | "$queryRaw"
>;

/** Oldest first. A week keeps the pace it was judged by. */
export async function pacesOf(
  db: Pick<Tx, "profile">,
  userId: string,
): Promise<PaceChoice[]> {
  const stored = await db.profile.findUnique({
    where: { userId },
    select: { paces: true },
  });
  return z.array(paceChoiceSchema).catch([]).parse(stored?.paces);
}

export async function loadStreak(
  db: StreakDb,
  student: { id: string; username: string; organizationId: string | null },
  now: Date,
) {
  const today = dayKeyOf(now);
  const thisWeek = weekKeyOfDay(today);
  const [active, { calendar, hasClassesNow }, paces, stored, countedClass] =
    await Promise.all([
      activeDaysOf(db, student.id, today),
      calendarOf(db, student, today),
      pacesOf(db, student.id),
      db.studyDay.findMany({
        where: { userId: student.id, day: { in: daysOfWeek(thisWeek) } },
        select: {
          day: true,
          writtenSec: true,
          openSec: true,
          focusSec: true,
        },
      }),
      db.class.findFirst({
        where: {
          course: { enrolledUsers: { some: { username: student.username } } },
          video: { videoType: { in: [...COUNTED_VIDEOS] } },
        },
        select: { id: true },
      }),
    ]);
  const pace = paceOf(paces, thisWeek);
  const nextPace = paceOf(paces, addDays(thisWeek, 7));
  const { run, runWeeks, bestRun, week } = streakOf({
    activeDays: active.map((one) => one.day),
    paces,
    calendar,
    today,
  });
  const days = week.days.map((day) => {
    const row = stored.find((one) => one.day === day.day);
    const { writtenSec = 0, openSec = 0, focusSec = 0 } = row ?? {};
    const study = { writtenSec, openSec, focusSec };
    return {
      ...day,
      because: active.find((one) => one.day === day.day)?.kinds ?? [],
      study: { ...study, restsOn: activeStudy(study) },
    };
  });
  return {
    run,
    runWeeks,
    bestRun,
    pace,
    nextPace: nextPace === pace ? null : nextPace,
    hasChosenPace: paces.length > 0,
    week: { ...week, days, hasClasses: hasClassesNow },
    doClassesCount:
      countedClass !== null ||
      active.some(({ kinds }) => kinds.includes("CLASS_ATTENDED")),
    studyGoal: {
      activeSec: POINT_LIMITS.studyActiveSec,
      paidDaysPerWeek: POINT_LIMITS.studyPaidDaysPerWeek,
    },
  };
}

/**
 * Starts next Monday, so a week cannot be rescued by lowering the pace. Someone
 * whose first week this is chooses for the current week too.
 */
export function choosePace(
  db: Db,
  userId: string,
  pace: Pace,
  now: Date,
): Promise<{ pace: Pace; fromWeek: WeekKey }> {
  return withStudents(db, [userId], async (tx) => {
    const thisWeek = weekKeyOf(now);
    const [earlier] = await activeDaysOf(tx, userId, addDays(thisWeek, -1));
    const fromWeek = earlier ? addDays(thisWeek, 7) : thisWeek;
    const stored = await pacesOf(tx, userId);
    const paces = [
      ...stored.filter((choice) => choice.fromWeek < fromWeek),
      { fromWeek, pace },
    ];
    await tx.profile.upsert({
      where: { userId },
      create: { userId, paces },
      update: { paces },
    });
    return { pace, fromWeek };
  });
}
