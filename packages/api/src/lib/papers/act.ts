import { TRPCError } from "@trpc/server";

import type { LogEntry } from "@tutly/utils/papers";
import { Prisma } from "@tutly/db/client";
import { endFor, isOver } from "@tutly/utils/papers";

import type { TRPCContext } from "../../trpc";
import type { Transaction } from "../idempotency";
import type { Sitting } from "./sitting";
import { enqueueAndForget } from "../../jobs/enqueue";
import { markTest } from "../../jobs/mark-test";
import { withLock } from "../idempotency";
import { requireTestToWatch, timesOf } from "./access";
import { forgetLiveTest } from "./live";
import { markSittings } from "./mark";
import { forgetRoom } from "./room";
import {
  entryOf,
  findSitting,
  handedIn,
  sqlJson,
  sqlTime,
  withEntries,
} from "./sitting";

const MINUTE = 60_000;

const refuse = (message: string) =>
  new TRPCError({ code: "CONFLICT", message });

/** What a person in the room does. Everything is written down with a name. */
async function inRoom(ctx: TRPCContext, testId: string) {
  const { user, test, mentor } = await requireTestToWatch(ctx, testId);
  const times = timesOf(test);
  if (!times) throw refuse("This test is still a draft");
  return { user, test, times, mentor };
}

/** What is for everybody. A mentor helps the own students one by one. */
async function asTeacher(ctx: TRPCContext, testId: string) {
  const room = await inRoom(ctx, testId);
  if (room.mentor)
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Only a teacher of the course can do this",
    });
  return room;
}

/** One of the students this person may look after. */
async function requireStudent(
  ctx: TRPCContext,
  courseId: string,
  username: string,
  mentor: string | null,
) {
  const student = await ctx.db.enrolledUsers.findFirst({
    where: {
      courseId,
      username,
      user: { role: "STUDENT" },
      ...(mentor && { mentorUsername: mentor }),
    },
    select: { user: { select: { id: true, username: true } } },
  });
  if (!student)
    throw new TRPCError({ code: "NOT_FOUND", message: "Student not found" });
  return student.user;
}

const moreExtra = (
  tx: Transaction,
  testId: string,
  username: string,
  by: number,
) =>
  tx.$executeRaw`
    update "Attachment"
    set paper = jsonb_set(
      jsonb_set(paper, array['needs', ${username}],
        coalesce(paper->'needs'->${username}, '{}'::jsonb)),
      array['needs', ${username}, 'extraMinutes'],
      to_jsonb(coalesce(
        (paper->'needs'->${username}->>'extraMinutes')::int, 0) + ${by}::int))
    where id = ${testId}`;

/** For one student, or for everybody who has not handed in. */
export async function giveTime(
  ctx: TRPCContext,
  input: { testId: string; username?: string; minutes: number },
): Promise<void> {
  const { testId, username, minutes } = input;
  const { user, test, times, mentor } = username
    ? await inRoom(ctx, testId)
    : await asTeacher(ctx, testId);
  const now = new Date();
  const line = entryOf(now, "moreTime", { minutes, by: user.name });

  if (!username) {
    await withLock(ctx.db, ["test", testId], async (tx) => {
      // Both ends move, so the time of nobody is counted twice.
      await tx.attachment.update({
        where: { id: testId },
        data: {
          dueDate: new Date(times.closesAt.getTime() + minutes * MINUTE),
          ...(times.minutes !== null && { minutes: { increment: minutes } }),
        },
        select: { id: true },
      });
      await tx.$executeRaw`
        update submission s
        set "editTime" = s."editTime" + make_interval(mins => ${minutes}::int),
          sitting = ${withEntries([line])}
        where s."attachmentId" = ${testId} and s.status = 'IN_PROGRESS'
          and s.sitting is not null`;
    });
    return forget(testId);
  }

  const student = await requireStudent(ctx, test.courseId, username, mentor);
  await withLock(ctx.db, ["sitting", testId, student.id], async (tx) => {
    const known = await findSitting(tx, testId, username);
    if (!known) {
      await moreExtra(tx, testId, username, minutes);
      return;
    }
    if (known.isHandedIn || isOver(known.endsAt, now))
      throw refuse("The time is over. Let this student back in instead");
    await tx.$executeRaw`
      update submission s
      set "editTime" = s."editTime" + make_interval(mins => ${minutes}::int),
        sitting = ${withEntries([line], {
          extraMinutes: known.sitting.extraMinutes + minutes,
        })}
      where s.id = ${known.id}`;
  });
  return forget(testId);
}

/**
 * The next device of this student may take over. After the end it also needs
 * minutes, and what was written on the device meanwhile still arrives.
 */
export async function letIn(
  ctx: TRPCContext,
  input: { testId: string; username: string; minutes: number },
): Promise<void> {
  const { testId, username, minutes } = input;
  const { user, test, times, mentor } = await inRoom(ctx, testId);
  if (test.paper.marksShownAt)
    throw refuse("The marks are released already. Take them back first");
  const student = await requireStudent(ctx, test.courseId, username, mentor);
  const now = new Date();

  await withLock(ctx.db, ["sitting", testId, student.id], async (tx) => {
    const known = await findSitting(tx, testId, username);
    if (!known) throw refuse("This student has not started yet");
    const isClosed = known.isHandedIn || isOver(known.endsAt, now);
    if (isClosed && minutes < 1)
      throw refuse("Say how many minutes this student gets");

    const from = isClosed ? now : known.endsAt;
    const given = new Date(from.getTime() + minutes * MINUTE);
    // Handed in by mistake: nobody loses time that was still left.
    const keepsOwnEnd =
      known.isHandedIn &&
      handedIn(known).by === "student" &&
      times.closesAt > now &&
      known.endsAt > given;
    const endsAt = keepsOwnEnd ? known.endsAt : given;
    const usual = endFor(times, known.startedAt);
    const extraMinutes = Math.round(
      (endsAt.getTime() - usual.getTime()) / MINUTE,
    );
    const more: Partial<Sitting> = { seat: null, extraMinutes };
    const lines: LogEntry[] = [entryOf(now, "letIn", { by: user.name })];
    if (minutes > 0 && !keepsOwnEnd)
      lines.push(entryOf(now, "moreTime", { minutes, by: user.name }));
    await tx.$executeRaw`
      update submission s
      set status = 'IN_PROGRESS', "editTime" = ${sqlTime(endsAt)},
        sitting = (${withEntries(lines, more)}) - 'marks'
      where s.id = ${known.id}`;
  });
  return forget(testId);
}

/** Hands in for one student, or for everybody and closes the test. */
export async function endTest(
  ctx: TRPCContext,
  input: { testId: string; username?: string },
): Promise<{ ended: number }> {
  const { testId, username } = input;
  const { user, test, mentor } = username
    ? await inRoom(ctx, testId)
    : await asTeacher(ctx, testId);
  const now = new Date();
  if (username) await requireStudent(ctx, test.courseId, username, mentor);

  const ended = await ctx.db.$transaction(async (tx) => {
    if (!username && test.closesAt && test.closesAt > now) {
      const opened = test.opensAt && test.opensAt < now;
      if (!opened) throw refuse("This test has not started yet");
      await tx.attachment.update({
        where: { id: testId },
        data: { dueDate: now },
        select: { id: true },
      });
    }
    return tx.$queryRaw<{ id: string }[]>`
      update submission s
      set status = 'SUBMITTED',
        "submissionDate" = least(${sqlTime(now)}, s."editTime"),
        sitting = ${withEntries([entryOf(now, "ended", { by: user.name })])}
      from "EnrolledUsers" e
      where s."attachmentId" = ${testId} and s.status = 'IN_PROGRESS'
        and s.sitting is not null and e.id = s."enrolledUserId"
        and ${username ? Prisma.sql`e.username = ${username}` : Prisma.sql`true`}
      returning s.id`;
  });
  if (username)
    await markSittings(
      ctx.db,
      testId,
      ended.map(({ id }) => id),
    );
  else await enqueueAndForget(markTest, { testId });
  forget(testId);
  return { ended: ended.length };
}

const MOST_MESSAGES = 30;

/** Shown on every open test within seconds. */
export async function tellEverybody(
  ctx: TRPCContext,
  input: { testId: string; text: string },
): Promise<void> {
  const { testId, text } = input;
  const { test } = await asTeacher(ctx, testId);
  if (test.paper.messages.length >= MOST_MESSAGES)
    throw refuse(`At most ${MOST_MESSAGES} messages are possible in one test`);
  const message = { at: new Date().toISOString(), text };
  await ctx.db.$executeRaw`
    update "Attachment"
    set paper = jsonb_set(paper, '{messages}',
      coalesce(paper->'messages', '[]'::jsonb) || ${sqlJson([message])})
    where id = ${testId}`;
  forget(testId);
}

function forget(testId: string) {
  forgetLiveTest(testId);
  forgetRoom(testId);
}
