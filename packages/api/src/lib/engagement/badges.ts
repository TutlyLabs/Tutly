import { z } from "zod";

import type { Db } from "@tutly/db";
import type { Prisma } from "@tutly/db/client";
import type { BadgeId } from "@tutly/utils/engagement";
import {
  BADGE_IDS,
  dayKeyOf,
  isSurprise,
  weekKeyOf,
} from "@tutly/utils/engagement";

import type { BadgeFacts, EarnedBadges } from "./badge-rules";
import type { Tx } from "./ledger";
import { SELF_REPORTED_TEST_TRIGGER } from "../submission-rules";
import { activeDaysOf } from "./activity";
import { mergeBadges, tallyBadges } from "./badge-rules";
import { openingOf } from "./league";
import { withStudents } from "./ledger";
import { calendarOf, pacesOf, streakOf } from "./streak";

interface Student {
  id: string;
  username: string;
  organizationId: string | null;
}

const storedSchema = z.partialRecord(
  z.enum(BADGE_IDS),
  z.object({
    count: z.number(),
    at: z.string(),
    course: z.string().nullable(),
    isSeen: z.boolean(),
  }),
);

const readStored = (value: unknown): EarnedBadges =>
  storedSchema.catch({}).parse(value ?? {});

const toStored = (badges: EarnedBadges): Prisma.InputJsonObject =>
  Object.fromEntries(
    Object.entries(badges).map(([id, badge]) => [id, { ...badge }]),
  );

/** The latest first. */
const listOf = (badges: EarnedBadges) =>
  BADGE_IDS.flatMap((id) => {
    const badge = badges[id];
    if (!badge) return [];
    const { at, ...rest } = badge;
    return [{ id, ...rest, at: new Date(at) }];
  }).sort((a, b) => b.at.getTime() - a.at.getTime());

/** What the column `Profile.badges` holds, the latest first. */
export const earnedIn = (stored: unknown) => listOf(readStored(stored));

/** What a student has earned so far, without looking for more. */
export async function storedBadges(
  db: Pick<Tx, "profile">,
  userId: string,
): Promise<EarnedBadges> {
  const profile = await db.profile.findUnique({
    where: { userId },
    select: { badges: true },
  });
  return readStored(profile?.badges);
}

async function factsOf(
  db: Db,
  { id: userId, username, organizationId }: Student,
  now: Date,
): Promise<BadgeFacts> {
  const today = dayKeyOf(now);
  const [
    enrolments,
    submissions,
    active,
    { calendar },
    paces,
    members,
    comeback,
    certificates,
    opening,
  ] = await Promise.all([
    db.enrolledUsers.findMany({
      where: { username, courseId: { not: null } },
      select: {
        startDate: true,
        course: { select: { id: true, title: true, startDate: true } },
      },
    }),
    db.submission.findMany({
      where: {
        status: "SUBMITTED",
        enrolledUser: { username },
        assignment: { attachmentType: "ASSIGNMENT" },
      },
      orderBy: [{ submissionDate: "asc" }, { id: "asc" }],
      select: {
        attachmentId: true,
        submissionDate: true,
        points: { select: { score: true, maxScore: true, source: true } },
        testRuns: {
          where: {
            trigger: { not: SELF_REPORTED_TEST_TRIGGER },
            status: { in: ["PASSED", "FAILED"] },
          },
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { status: true },
        },
        assignment: {
          select: {
            courseId: true,
            dueDate: true,
            class: { select: { courseId: true } },
          },
        },
      },
    }),
    activeDaysOf(db, userId, today),
    calendarOf(db, { username, organizationId }, today),
    pacesOf(db, userId),
    db.leagueMember.findMany({
      where: { userId, finalPoints: { not: null } },
      select: { weekKey: true, finalPlace: true, tier: true, movedUp: true },
    }),
    db.pointEvent.groupBy({
      by: ["day"],
      where: { userId, kind: "COMEBACK" },
      _sum: { points: true },
      orderBy: { day: "asc" },
    }),
    db.certificate.findMany({
      where: { userId, takenBackAt: null },
      orderBy: { finishedAt: "asc" },
      select: { courseTitle: true, finishedAt: true },
    }),
    organizationId ? openingOf(db, organizationId, weekKeyOf(now)) : null,
  ]);
  const courses = enrolments.flatMap(({ course }) => (course ? [course] : []));
  const offers = await db.$queryRaw<
    {
      courseId: string;
      assignments: number;
      hasSecondTry: boolean;
      hasTests: boolean;
    }[]
  >`
    select coalesce(a."courseId", c."courseId") as "courseId",
      count(*)::int as assignments,
      bool_or(coalesce(a."maxSubmissions", 1) > 1) as "hasSecondTry",
      bool_or(exists (
        select 1 from "SubmissionTestRun" r where r."assignmentId" = a.id
      )) as "hasTests"
    from "Attachment" a left join "Class" c on c.id = a."classId"
    where a."attachmentType" = 'ASSIGNMENT'
      and coalesce(a."courseId", c."courseId") =
        any(${courses.map(({ id }) => id)}::text[])
    group by 1`;

  const work = new Map<string, BadgeFacts["work"][number]>();
  for (const { attachmentId, assignment, ...attempt } of submissions) {
    const one = work.get(attachmentId) ?? {
      id: attachmentId,
      courseId: assignment.courseId ?? assignment.class?.courseId ?? null,
      dueDate: assignment.dueDate,
      attempts: [],
    };
    const [run] = attempt.testRuns;
    one.attempts.push({
      at: attempt.submissionDate,
      marks: attempt.points,
      hasPassedAll: run ? run.status === "PASSED" : null,
    });
    work.set(attachmentId, one);
  }
  const days = active.map(({ day }) => day);
  const joined = enrolments
    .map(({ startDate, course }) =>
      course && course.startDate > startDate ? course.startDate : startDate,
    )
    .sort((a, b) => a.getTime() - b.getTime())[0];
  return {
    work: [...work.values()],
    courses: courses.map(({ id, title }) => {
      const offer = offers.find(({ courseId }) => courseId === id);
      return {
        id,
        title,
        assignments: offer?.assignments ?? 0,
        hasSecondTry: offer?.hasSecondTry ?? false,
        hasTests: offer?.hasTests ?? false,
      };
    }),
    activeDays: days,
    joinedOn: joined ? dayKeyOf(joined) : null,
    bestRunWeeks: streakOf({ activeDays: days, paces, calendar, today })
      .bestRunWeeks,
    // Weeks before the league opened were never shown to anyone.
    league: members
      .filter(({ weekKey }) => opening?.opensOn && weekKey >= opening.opensOn)
      .map(({ weekKey, finalPlace, tier, movedUp }) => ({
        weekKey,
        place: finalPlace,
        tier: movedUp ? tier + 1 : tier,
      })),
    cameBackOn: comeback.find((day) => (day._sum.points ?? 0) > 0)?.day ?? null,
    finished: certificates.map(({ courseTitle, finishedAt }) => ({
      course: courseTitle,
      at: finishedAt,
    })),
  };
}

/** Everything about the badges of one student, and stores what is new. */
export async function badgesOf(db: Db, student: Student, now: Date) {
  const facts = await factsOf(db, student, now);
  const tallies = tallyBadges(facts, dayKeyOf(now));
  const stored = await storedBadges(db, student.id);
  const found = mergeBadges(stored, tallies, now);
  let { badges } = found;
  if (found.hasChanged) {
    badges = await withStudents(db, [student.id], async (tx) => {
      const latest = await storedBadges(tx, student.id);
      const merged = mergeBadges(latest, tallies, now).badges;
      await tx.profile.upsert({
        where: { userId: student.id },
        create: { userId: student.id, badges: toStored(merged) },
        update: { badges: toStored(merged) },
      });
      return merged;
    });
  }

  const earned = listOf(badges);
  const open = BADGE_IDS.flatMap((id) => {
    const tally = tallies.get(id);
    if (!tally || badges[id] || isSurprise(id)) return [];
    // Being late is nothing to work towards.
    if (id === "late" || id === "back") return [];
    const { have, need } = tally;
    // The only course needs no name.
    const course = facts.courses.length > 1 ? tally.course : null;
    return [{ id, have, need, course: course ?? null }];
  }).sort((a, b) => b.have / b.need - a.have / a.need);
  return {
    earned,
    open,
    surprisesLeft: BADGE_IDS.filter((id) => isSurprise(id) && !badges[id])
      .length,
  };
}

export async function markBadgesSeen(
  db: Db,
  userId: string,
  ids: readonly BadgeId[],
): Promise<void> {
  await withStudents(db, [userId], async (tx) => {
    const badges = await storedBadges(tx, userId);
    for (const id of ids) {
      const badge = badges[id];
      if (badge) badges[id] = { ...badge, isSeen: true };
    }
    await tx.profile.updateMany({
      where: { userId },
      data: { badges: toStored(badges) },
    });
  });
}
