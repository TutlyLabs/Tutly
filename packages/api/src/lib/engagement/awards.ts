import type { Db, PointEventKind } from "@tutly/db";
import type { Mark } from "@tutly/utils/engagement";
import {
  bestShare,
  classDayOf,
  dayKeyOf,
  markDayOf,
  POINT_LIMITS,
  POINTS,
  sharePoints,
  submissionPoints,
} from "@tutly/utils/engagement";

import type { Claim, Tx } from "./ledger";
import {
  claimKey,
  heldAwards,
  inBatches,
  settle,
  withStudents,
} from "./ledger";
import { isInReach, reachOf } from "./reach";

export interface Earned {
  organizationId: string | null;
  userIds: string[];
}

interface Student {
  id: string;
  username: string;
  organizationId: string | null;
}

type Entry = Pick<Claim, "kind" | "refId" | "points" | "basis" | "day"> & {
  userId: string;
  correction?: string;
};

interface Work {
  courseId: string | null;
  who: { userIds: string[] } | { usernames: string[] };
  correction: string;
  /** Runs while the students are locked, so it must read what it needs. */
  read: (tx: Tx, students: Student[]) => Promise<Entry[]>;
}

/** Only students of colleges and courses with points switched on. */
async function settleFor(
  db: Db,
  { courseId, who, correction, read }: Work,
  now: Date,
): Promise<Earned[]> {
  const people = await db.user.findMany({
    where: {
      role: "STUDENT",
      ...("userIds" in who
        ? { id: { in: who.userIds } }
        : { username: { in: who.usernames } }),
    },
    select: { id: true, username: true, organizationId: true },
  });
  const byOrganization = new Map<string | null, Student[]>();
  for (const person of people) {
    const others = byOrganization.get(person.organizationId) ?? [];
    byOrganization.set(person.organizationId, [...others, person]);
  }

  const results: Earned[] = [];
  for (const [organizationId, students] of byOrganization) {
    const reach = await reachOf(db, organizationId, ["engagement.points"]);
    if (!isInReach(reach["engagement.points"], courseId)) continue;
    for (const batch of inBatches(students)) {
      const ids = batch.map((student) => student.id);
      const changed = await withStudents(db, ids, async (tx) => {
        const entries = await read(tx, batch);
        const claims = entries.map((entry) => ({
          courseId,
          correction,
          ...entry,
        }));
        return settle(tx, claims, now);
      });
      if (changed.size > 0)
        results.push({ organizationId, userIds: [...changed] });
    }
  }
  return results;
}

const holdersOf = async (db: Db, kinds: PointEventKind[], refId: string) => {
  const rows = await db.pointEvent.findMany({
    where: { kind: { in: kinds }, refId },
    distinct: ["userId"],
    select: { userId: true },
  });
  return rows.map((row) => row.userId);
};

/** Attendance. Without `usernames`, everyone in the class. */
export async function settleClass(
  db: Db,
  classId: string,
  now: Date,
  usernames?: readonly string[],
): Promise<Earned[]> {
  const cls = await db.class.findUnique({
    where: { id: classId },
    select: { courseId: true, startTime: true, createdAt: true },
  });
  if (!cls) return [];
  // Attendance often arrives long after the class, and many classes at once.
  const day = [classDayOf(cls), dayKeyOf(now)].sort()[0]!;

  let who: Work["who"];
  if (usernames) {
    who = { usernames: [...usernames] };
  } else {
    const [present, holders] = await Promise.all([
      db.attendance.findMany({
        where: { classId },
        select: { user: { select: { id: true } } },
      }),
      holdersOf(db, ["CLASS_ATTENDED"], classId),
    ]);
    const userIds = [...present.map((row) => row.user.id), ...holders];
    who = { userIds: [...new Set(userIds)] };
  }

  const read: Work["read"] = async (tx, students) => {
    const attendance = await tx.attendance.findMany({
      where: {
        classId,
        username: { in: students.map((student) => student.username) },
      },
      select: { username: true, attended: true },
    });
    return students.map(({ id: userId, username }): Entry => {
      const row = attendance.find((one) => one.username === username);
      const isPresent = row?.attended === true;
      return {
        userId,
        kind: "CLASS_ATTENDED",
        refId: classId,
        points: isPresent ? POINTS.classAttended : 0,
        basis: isPresent ? "PRESENT" : null,
        day,
      };
    });
  };

  return settleFor(
    db,
    {
      courseId: cls.courseId,
      who,
      correction: "The attendance for this class was corrected",
      read,
    },
    now,
  );
}

/** Whose hand-in is among the first few of their day, which are the ones that pay. */
async function withinDailyLimit(
  tx: Tx,
  assignmentId: string,
  usernames: string[],
): Promise<Set<string>> {
  const rows = await tx.$queryRaw<{ username: string }[]>`
    with first_try as (
      select e.username, s."attachmentId", min(s."submissionDate") as at
      from submission s
      join "EnrolledUsers" e on e.id = s."enrolledUserId"
      join "Attachment" a
        on a.id = s."attachmentId" and a."attachmentType" = 'ASSIGNMENT'
      where s.status = 'SUBMITTED' and e.username = any(${usernames}::text[])
      group by 1, 2
    ), numbered as (
      select username, "attachmentId", row_number() over (
        partition by username, (at + interval '330 minutes')::date
        order by at, "attachmentId"
      ) as number
      from first_try
    )
    select username from numbered
    where "attachmentId" = ${assignmentId}
      and number <= ${POINT_LIMITS.handInsPerDay}`;
  return new Set(rows.map((row) => row.username));
}

/** Handing in and quality. Without `usernames`, everyone who handed in. */
export async function settleAssignment(
  db: Db,
  assignmentId: string,
  now: Date,
  usernames?: readonly string[],
): Promise<Earned[]> {
  const assignment = await db.attachment.findUnique({
    where: { id: assignmentId },
    select: {
      courseId: true,
      attachmentType: true,
      dueDate: true,
      class: { select: { courseId: true } },
    },
  });
  if (assignment?.attachmentType !== "ASSIGNMENT") return [];

  let who: Work["who"];
  if (usernames) {
    who = { usernames: [...usernames] };
  } else {
    const [handedIn, holders] = await Promise.all([
      db.enrolledUsers.findMany({
        where: {
          submission: {
            some: { attachmentId: assignmentId, status: "SUBMITTED" },
          },
        },
        select: { user: { select: { id: true } } },
      }),
      holdersOf(
        db,
        ["ASSIGNMENT_SUBMITTED", "ASSIGNMENT_QUALITY"],
        assignmentId,
      ),
    ]);
    const userIds = [...handedIn.map((row) => row.user.id), ...holders];
    who = { userIds: [...new Set(userIds)] };
  }

  const read: Work["read"] = async (tx, students) => {
    const paidFor = ({ id: userId }: Student) =>
      ({ userId, kind: "ASSIGNMENT_SUBMITTED", refId: assignmentId }) as const;
    const held = await heldAwards(tx, students.map(paidFor));
    const usernames = students.map((student) => student.username);
    const isPaid = await withinDailyLimit(tx, assignmentId, usernames);
    const submissions = await tx.submission.findMany({
      where: {
        attachmentId: assignmentId,
        status: "SUBMITTED",
        enrolledUser: { username: { in: usernames } },
      },
      orderBy: [{ submissionDate: "asc" }, { id: "asc" }],
      select: {
        submissionDate: true,
        enrolledUser: { select: { username: true } },
        points: {
          select: {
            score: true,
            maxScore: true,
            source: true,
            updatedAt: true,
          },
        },
      },
    });
    const today = dayKeyOf(now);
    return students.flatMap((student): Entry[] => {
      const { id: userId, username } = student;
      const mine = submissions.filter(
        (one) => one.enrolledUser.username === username,
      );
      const first = mine[0];
      const points =
        first && isPaid.has(username)
          ? submissionPoints(first.submissionDate, assignment.dueDate)
          : 0;
      const paid = held.get(claimKey(paidFor(student)));
      // A due date that is set or moved later takes nothing away.
      const isKept = first && paid && paid.points > points;
      const attempts: Mark[][] = mine.map((one) => one.points);
      const share = bestShare(attempts);
      const [marked] = mine
        .flatMap(({ submissionDate: submittedAt, points: marks }) =>
          marks.map(({ updatedAt: markedAt }) => ({ submittedAt, markedAt })),
        )
        .sort((a, b) => b.markedAt.getTime() - a.markedAt.getTime());
      return [
        {
          userId,
          kind: "ASSIGNMENT_SUBMITTED",
          refId: assignmentId,
          points: isKept ? paid.points : points,
          basis: isKept
            ? paid.basis
            : points === 0
              ? null
              : points === POINTS.submitted
                ? "HANDED_IN"
                : "LATE",
          day: first ? dayKeyOf(first.submissionDate) : today,
        },
        {
          userId,
          kind: "ASSIGNMENT_QUALITY",
          refId: assignmentId,
          points: share === null ? 0 : sharePoints(share, POINTS.qualityMax),
          basis: share === null ? null : share.toFixed(3),
          day: marked ? markDayOf(marked) : today,
        },
      ];
    });
  };

  return settleFor(
    db,
    {
      courseId: assignment.courseId ?? assignment.class?.courseId ?? null,
      who,
      correction: "Your work was marked again or removed",
      read,
    },
    now,
  );
}
