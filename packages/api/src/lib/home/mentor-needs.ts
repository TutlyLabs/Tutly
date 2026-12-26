import type { Db } from "@tutly/db";

import type { MentorNeeds, NeedReason } from "../../schemas/home";
import type { History } from "../attendance-history";
import { attendanceHistory, IS_EARLY } from "../attendance-history";
import { isSolutionPath, isTestPath } from "../template-policy";
import { readTestNames } from "../test-names";
import { hasJustStarted, MISSED_IN_A_ROW, stoppedHandingIn } from "./needs";

const STUCK_AFTER = 3;
const STUCK_DAYS = 14;
const MAX_RUNS = 10;
const MAX_STUCK = 200;
const MAX_NAME = 120;
const EARLY_TIMES = 2;

export interface Group {
  courseId: string;
  mentorUsername: string;
}

const neverHandedIn = (db: Db, { courseId, mentorUsername }: Group) =>
  db.enrolledUsers.findMany({
    where: {
      courseId,
      mentorUsername,
      user: {
        enrolledUsers: {
          none: {
            courseId,
            submission: { some: { status: "SUBMITTED" } },
          },
        },
      },
    },
    select: { username: true },
  });

/** When they were last there, and the short stays in the last five classes. */
const visitsOf = (
  db: Db,
  courseId: string,
  usernames: string[],
  now: Date,
) => db.$queryRaw<
  { username: string; lastThere: Date | null; minutes: number[] }[]
>`
  with held as (
    select *, row_number() over (order by "heldAt" desc, id) as turn
    from (
      select k.id, coalesce(k."startTime", k."createdAt") as "heldAt"
      from "Class" k where k."courseId" = ${courseId}
        and exists (select 1 from "Attendance" a where a."classId" = k.id)
    ) taken where "heldAt" <= ${now}
  )
  select r.username, max(h."heldAt") filter (where r.attended) as "lastThere",
    coalesce(array_agg(r."attendedDuration" order by h."heldAt")
      filter (where h.turn <= 5 and ${IS_EARLY}), '{}') as minutes
  from held h join "Attendance" r on r."classId" = h.id
  where r.username = any(${usernames}::text[])
  group by r.username`;

interface Run {
  outputSummary: unknown;
}
interface Result {
  title: string;
  passed: boolean;
  visibility?: string;
}

const isHiddenPath = (path: string) =>
  isTestPath(path) &&
  (isSolutionPath(path) || path.toLowerCase().includes("__hidden__"));

/** The names of the visible tests that failed in a run. */
function failedIn({ outputSummary }: Run): string[] {
  const { results = [] } = (outputSummary ?? {}) as { results?: Result[] };
  return results.flatMap(({ title, passed, visibility }) => {
    // "/app.test.ts > Assignment: Fetch users > Task 1: Show a list"
    const parts = title.split(" > ").map((part) => part.trim());
    const name = parts[parts.length - 1];
    const isHidden = visibility === "HIDDEN" || parts.some(isHiddenPath);
    if (passed || isHidden || !name || name === "<compile error>") return [];
    return [name.slice(0, MAX_NAME)];
  });
}

/** The test that failed most often in a row, up to the latest run. */
export function longestFailure(newestFirst: readonly Run[]) {
  const failed = newestFirst.map((run) => new Set(failedIn(run)));
  const found = [...(failed[0] ?? [])].map((test) => {
    const passedAt = failed.findIndex((names) => !names.has(test));
    return { test, times: passedAt === -1 ? failed.length : passedAt };
  });
  return found.sort((a, b) => b.times - a.times)[0] ?? null;
}

/** Students for whom the same visible test keeps failing. */
async function stuckIn(db: Db, group: Group, now: Date) {
  const since = new Date(now.getTime() - STUCK_DAYS * 24 * 60 * 60_000);
  const failing = await db.$queryRaw<
    { username: string; assignmentId: string; runs: string[] }[]
  >`
    select e.username, x."assignmentId",
      array_agg(x.id order by x."createdAt" desc, x.id) as runs
    from "EnrolledUsers" e
    join submission s on s."enrolledUserId" = e.id
    join "SubmissionTestRun" x on x."submissionId" = s.id
    where e."courseId" = ${group.courseId}
      and e."mentorUsername" = ${group.mentorUsername}
      and x."createdAt" >= ${since} and x."visibleTotal" > 0
    group by e.username, x."assignmentId"
    having count(*) >= ${STUCK_AFTER}
      and (array_agg(x."visiblePassed" < x."visibleTotal"
        order by x."createdAt" desc, x.id))[1]
    order by max(x."createdAt") desc limit ${MAX_STUCK}`;
  const stuck = new Map<string, NeedReason>();
  if (failing.length === 0) return stuck;
  const recent = failing.map((row) => ({
    ...row,
    runs: row.runs.slice(0, MAX_RUNS),
  }));
  const [runs, work] = await Promise.all([
    db.submissionTestRun.findMany({
      where: { id: { in: recent.flatMap((row) => row.runs) } },
      select: { id: true, outputSummary: true },
    }),
    db.attachment.findMany({
      where: { id: { in: recent.map((row) => row.assignmentId) } },
      select: { id: true, title: true, testNames: true },
    }),
  ]);
  const runOf = new Map(runs.map((run) => [run.id, run]));
  const workOf = new Map(work.map((item) => [item.id, item]));
  for (const { username, assignmentId, runs: ids } of recent) {
    // The assignment they worked on last comes first.
    if (stuck.has(username)) continue;
    const failure = longestFailure(ids.flatMap((id) => runOf.get(id) ?? []));
    const item = workOf.get(assignmentId);
    if (!item || !failure || failure.times < STUCK_AFTER) continue;
    const [topic = null] = readTestNames(item.testNames).topics;
    const { id, title } = item;
    stuck.set(username, {
      kind: "STUCK",
      work: { id, title, topic },
      ...failure,
    });
  }
  return stuck;
}

/**
 * Everyone of a group who needs their mentor, with every reason, the most
 * useful first. `needs.ts` decides who is missing and who stopped handing in,
 * so the home of the instructor says the same.
 */
export async function mentorNeeds(
  db: Db,
  group: Group,
  now = new Date(),
): Promise<MentorNeeds> {
  const [histories, stopped, never, stuckOnes] = await Promise.all([
    attendanceHistory(db, { ...group, until: now }),
    stoppedHandingIn(db, [group.courseId], now),
    neverHandedIn(db, group),
    stuckIn(db, group, now),
  ]);
  const usernames = histories.map(({ username }) => username);
  const visits = await visitsOf(db, group.courseId, usernames, now);
  const visitOf = new Map(visits.map((row) => [row.username, row]));
  const lastWorkOf = new Map(
    stopped.map((row) => [row.username, row.lastWork]),
  );
  const hasNothing = new Set(never.map(({ username }) => username));

  const needOf = (student: History) => {
    const { username, missedInARow: inARow, attended, held } = student;
    const { lastThere = null, minutes = [] } = visitOf.get(username) ?? {};
    const isMissing = inARow >= MISSED_IN_A_ROW;
    const isGone = isMissing && !hasJustStarted(student);
    const missed: NeedReason[] = isMissing
      ? [
          { kind: "MISSED", inARow, attended, held, lastThere },
          ...(hasNothing.has(username)
            ? [{ kind: "NOTHING_HANDED_IN" as const }]
            : []),
        ]
      : [];
    const lastWork = lastWorkOf.get(username);
    const stuck = stuckOnes.get(username);
    const reasons: NeedReason[] = [
      ...(isGone ? [] : missed),
      ...(stuck ? [stuck] : []),
      ...(lastWork === undefined
        ? []
        : [{ kind: "STOPPED" as const, lastWork }]),
      ...(minutes.length >= EARLY_TIMES
        ? [{ kind: "LEFT_EARLY" as const, minutes }]
        : []),
      ...(isGone ? missed : []),
    ];
    return { student, reasons, isGone: isGone && !stuck };
  };

  const ORDER = ["MISSED", "STUCK", "STOPPED", "LEFT_EARLY"];
  const rankOf = ({ reasons, isGone }: ReturnType<typeof needOf>) =>
    isGone ? ORDER.length : ORDER.indexOf(reasons[0]!.kind);
  const items = histories
    .map(needOf)
    .filter(({ reasons }) => reasons.length > 0)
    .sort(
      (a, b) =>
        rankOf(a) - rankOf(b) ||
        a.student.missedInARow - b.student.missedInARow ||
        b.student.attended - a.student.attended,
    )
    .map(({ student: { id, username, name, image, last }, reasons }) => ({
      person: { id, username, name, image },
      reasons,
      last,
    }));
  const count = (kind: NeedReason["kind"]) =>
    items.filter(({ reasons }) => reasons.some((item) => item.kind === kind))
      .length;
  return {
    counts: {
      all: items.length,
      missed: count("MISSED"),
      stopped: count("STOPPED"),
      stuck: count("STUCK"),
    },
    items,
  };
}
