import { TRPCError } from "@trpc/server";

import type { Db } from "@tutly/db";
import { addDays, dayKeyOf, startOfDay } from "@tutly/utils/engagement";

import type { Lately } from "../../schemas/home";
import type { Learner } from "./own-course";
import { LATELY_SHOWN } from "../../schemas/home";
import { addMarks } from "../student-work";
import { TEST_RUNNER_SOURCE } from "../test-run-scoring";
import { chooseCourse, latestTests, readCourse } from "./own-course";
import { excerpt } from "./text";

const DAYS = 14;
const SHOWN = LATELY_SHOWN.home;
/** For a page that shows nothing else. */
const ALL = { days: 60, shown: LATELY_SHOWN.all };
const MAX_TEXT = 280;

type Work = Awaited<ReturnType<typeof readCourse>>["work"][number];

const latest = <T extends { at: Date }>(list: T[]) =>
  list.sort((a, b) => b.at.getTime() - a.at.getTime())[0];

/** The last time a person marked it. The test runner gives points as well. */
export function lastMark({ submissions }: Pick<Work, "submissions">) {
  return latest(
    submissions.flatMap(({ points, review }) => {
      const byPerson = points.filter(
        ({ source }) => source !== TEST_RUNNER_SOURCE,
      );
      if (byPerson.length === 0) return [];
      const saved = Math.max(...byPerson.map((p) => p.updatedAt.getTime()));
      return [
        {
          at: review?.reviewedAt ?? new Date(saved),
          by: review?.reviewer?.name ?? null,
          ...addMarks(points),
        },
      ];
    }),
  );
}

export const lastHandIn = ({ submissions }: Pick<Work, "submissions">) =>
  latest(
    submissions
      .filter(({ status }) => status === "SUBMITTED")
      .map(({ submissionDate }) => ({ at: submissionDate })),
  );

interface MessageRow {
  id: string;
  username: string;
  name: string;
  image: string | null;
  groupId: string;
  content: string;
  at: Date;
}

/** The latest one of each group: written to me alone, or by my mentor. */
const messagesTo = (
  db: Db,
  { id }: Learner,
  courseId: string,
  mentorId: string | null,
  since: Date,
) => db.$queryRaw<MessageRow[]>`
  select * from (
    select distinct on (g.id) u.id, u.username, u.name, u.image,
      g.id as "groupId", m.content, m."createdAt" as at
    from "GroupMember" me
    join "ChatGroup" g on g.id = me."groupId" and g."archivedAt" is null
    join "Message" m on m."groupId" = g.id and m."createdAt" >= ${since}
      and m.type = 'TEXT' and m."deletedAt" is null
      and m."senderId" <> ${id}
      and (g.type = 'DIRECT'
        or g."courseId" = ${courseId} and m."senderId" = ${mentorId})
    join "User" u on u.id = m."senderId"
    where me."userId" = ${id}
    order by g.id, m."createdAt" desc
  ) newest order by at desc limit ${SHOWN}`;

/** The latest answer of somebody else to each of my questions. */
const answersTo = (db: Db, userId: string, courseId: string, since: Date) =>
  db.response.findMany({
    where: {
      createdAt: { gte: since },
      userId: { not: userId },
      doubt: { userId, courseId },
    },
    select: {
      description: true,
      createdAt: true,
      doubtId: true,
      user: { select: { id: true, username: true, name: true, image: true } },
    },
    distinct: ["doubtId"],
    orderBy: { createdAt: "desc" },
    take: SHOWN,
  });

/**
 * What happened in the last two weeks, the latest first. It leaves out what the
 * page shows already, as the next class to watch or as work to do, unless `all`.
 */
export async function latelyFor(
  db: Db,
  learner: Learner,
  courseId: string,
  all = false,
  now = new Date(),
): Promise<Lately> {
  const { username, id: userId } = learner;
  const { chosen } = await chooseCourse(db, username, courseId, now);
  if (!chosen) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Not in this course" });
  }
  const since = startOfDay(addDays(dayKeyOf(now), -(all ? ALL.days : DAYS)));
  const mentorId = chosen.mentor?.id ?? null;
  const [{ classes, work, watch }, messages, answers] = await Promise.all([
    readCourse(db, learner, chosen, now),
    messagesTo(db, learner, courseId, mentorId, since),
    answersTo(db, userId, courseId, since),
  ]);

  const isWatched = new Set(all ? [] : watch.map(({ id }) => id));
  const items: Lately = [
    ...work.flatMap((item) => {
      const mark = lastMark(item);
      const shown = { id: item.id, title: item.title };
      return mark ? [{ kind: "MARKED" as const, work: shown, ...mark }] : [];
    }),
    ...work.flatMap((item) => {
      const handIn = lastHandIn(item);
      if (!handIn) return [];
      const mark = lastMark(item);
      return [
        {
          kind: "HANDED_IN" as const,
          work: { id: item.id, title: item.title },
          tests: null,
          mark: mark ? { score: mark.score, maxScore: mark.maxScore } : null,
          ...handIn,
        },
      ];
    }),
    ...classes
      // A class that still runs is what comes next.
      .filter(({ id, live }) => !live && !isWatched.has(id))
      .map(({ id, number, title, date, hasVideo }) => ({
        kind: "CLASS" as const,
        at: date,
        class: { id, number, title, hasRecording: hasVideo },
      })),
    ...messages.map(({ groupId, content, at, ...person }) => ({
      kind: "WROTE" as const,
      at,
      person,
      text: excerpt(content, MAX_TEXT),
      groupId,
    })),
    ...answers.map(({ user, description, createdAt, doubtId }) => ({
      kind: "ANSWERED" as const,
      at: createdAt,
      person: user,
      text: excerpt(description ?? "", MAX_TEXT),
      questionId: doubtId,
    })),
  ];
  const shown = items
    .filter(({ at }) => at >= since && at <= now)
    .sort((a, b) => b.at.getTime() - a.at.getTime())
    .slice(0, all ? ALL.shown : SHOWN);

  const tests = await latestTests(
    db,
    username,
    shown.flatMap((item) => (item.kind === "HANDED_IN" ? item.work.id : [])),
  );
  return shown.map((item) =>
    item.kind === "HANDED_IN"
      ? { ...item, tests: tests.get(item.work.id) ?? null }
      : item,
  );
}
