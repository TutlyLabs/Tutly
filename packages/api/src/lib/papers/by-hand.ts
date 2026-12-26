import { TRPCError } from "@trpc/server";

import type { Mark } from "@tutly/utils/papers";

import type { TRPCContext } from "../../trpc";
import type { Transaction } from "../idempotency";
import type { Sitting } from "./sitting";
import { requireUser } from "../authorization";
import { withLock } from "../idempotency";
import { requireTestToWatch } from "./access";
import { closeAndMark, markSittings } from "./mark";
import { loadSat } from "./results";
import { sqlJson } from "./sitting";

export interface AnswerToRead {
  sittingId: string;
  number: number;
  answer: string;
  /** In hundredths, `null` while nobody has read it. */
  points: number | null;
  note: string | null;
}

/**
 * All answers to one question, for reading them one after another. Without
 * names, so that nobody is marked by who they are.
 */
export async function answersToRead(
  ctx: TRPCContext,
  { testId, item }: { testId: string; item: string },
): Promise<AnswerToRead[]> {
  const { test, mentor } = await requireTestToWatch(ctx, testId);
  await closeAndMark(ctx.db, { testId });
  const sat = await loadSat(ctx.db, testId);
  const mine = mentor
    ? await ctx.db.enrolledUsers.findMany({
        where: { courseId: test.courseId, mentorUsername: mentor },
        select: { username: true },
      })
    : null;
  const isMine = mine && new Set(mine.map(({ username }) => username));
  const answers = [...sat.values()].flatMap((own): AnswerToRead[] => {
    if (!own.isHandedIn || (isMine && !isMine.has(own.username))) return [];
    const index = own.sitting.drawn.findIndex((drawn) => drawn.item === item);
    const given = own.answers[index + 1];
    if (index < 0 || typeof given !== "string" || !given.trim()) return [];
    const byHand = own.sitting.byHand?.[index + 1];
    return [
      {
        sittingId: own.id,
        number: index + 1,
        answer: given,
        points: byHand?.points ?? null,
        note: byHand?.note ?? null,
      },
    ];
  });
  // By id, because the order of handing in would tell who wrote it.
  return answers.sort((a, b) => (a.sittingId < b.sittingId ? -1 : 1));
}

/** Marks for a text, or instead of the counted ones. `null` takes them back. */
export async function giveMarks(
  ctx: TRPCContext,
  input: {
    testId: string;
    sittingId: string;
    number: number;
    points: number | null;
    note?: string;
  },
): Promise<{ total: Mark }> {
  const { testId, sittingId, number, points, note } = input;
  const user = requireUser(ctx);
  const { mentor } = await requireTestToWatch(ctx, testId);

  await withLock(ctx.db, ["marks", sittingId], async (tx) => {
    const row = await tx.submission.findFirst({
      where: {
        id: sittingId,
        attachmentId: testId,
        status: "SUBMITTED",
        ...(mentor && { enrolledUser: { mentorUsername: mentor } }),
      },
      select: { sitting: true },
    });
    const sitting = row?.sitting as unknown as Sitting | undefined;
    const item = sitting?.drawn[number - 1];
    if (!sitting || !item)
      throw new TRPCError({ code: "NOT_FOUND", message: "Answer not found" });
    if (points !== null && points > item.points)
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: `This question has at most ${item.points / 100} marks`,
      });
    await saveByHand(tx, sittingId, number, points, note, user.name);
  });
  await markSittings(ctx.db, testId, [sittingId]);
  const after = await ctx.db.submission.findUniqueOrThrow({
    where: { id: sittingId },
    select: { sitting: true },
  });
  return {
    total: (after.sitting as unknown as Sitting).marks?.total ?? null,
  };
}

const saveByHand = (
  tx: Transaction,
  sittingId: string,
  number: number,
  points: number | null,
  note: string | undefined,
  by: string,
) => {
  const key = String(number);
  return points === null
    ? tx.$executeRaw`
        update submission s
        set sitting = s.sitting #- array['byHand', ${key}]
        where s.id = ${sittingId}`
    : tx.$executeRaw`
        update submission s
        set sitting = s.sitting || jsonb_build_object('byHand',
          coalesce(s.sitting->'byHand', '{}'::jsonb)
            || ${sqlJson({ [key]: { points, by, ...(note && { note }) } })})
        where s.id = ${sittingId}`;
};
