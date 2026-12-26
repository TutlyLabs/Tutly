import type { z } from "zod";
import { TRPCError } from "@trpc/server";

import { GRACE_SECONDS } from "@tutly/utils/papers";

import type { lateSchema } from "../../schemas/papers";
import type { TRPCContext } from "../../trpc";
import type { Transaction } from "../idempotency";
import type { LateAnswer } from "./sitting";
import { enqueueAndForget } from "../../jobs/enqueue";
import { tellLate } from "../../jobs/tell-late";
import { requireUser } from "../authorization";
import { withLock } from "../idempotency";
import { requireTestToManage } from "./access";
import { closeAndMark, markSittings } from "./mark";
import {
  entryOf,
  findSitting,
  handedIn,
  sqlJson,
  withEntries,
} from "./sitting";

const refuse = (message: string) =>
  new TRPCError({ code: "CONFLICT", message });

const putAnswers = (
  tx: Transaction,
  sittingId: string,
  given: Record<string, LateAnswer["given"]>,
) => tx.$executeRaw`
  update submission s
  set data = s.data || jsonb_build_object('answers',
    (s.data->'answers') || ${sqlJson(given)})
  where s.id = ${sittingId}`;

const lockOf = (testId: string, userId: string) => ["sitting", testId, userId];

/**
 * Answers from a time without internet that arrive after the end. Nobody can
 * check the clock of a device, so they are kept beside the test until a
 * teacher decides. What was on its way when the test ended just counts.
 */
export async function sendLate(
  ctx: TRPCContext,
  input: { sittingId: string } & z.output<typeof lateSchema>,
) {
  const user = requireUser(ctx);
  const own = await ctx.db.submission.findFirst({
    where: {
      id: input.sittingId,
      enrolledUser: { username: user.username },
      assignment: { attachmentType: "TEST" },
    },
    select: { attachmentId: true },
  });
  if (!own)
    throw new TRPCError({ code: "NOT_FOUND", message: "Test not found" });
  const testId = own.attachmentId;
  await closeAndMark(ctx.db, { testId });
  const now = new Date();

  const sent = await withLock(ctx.db, lockOf(testId, user.id), async (tx) => {
    const known = await findSitting(tx, testId, user.username);
    if (!known?.isHandedIn) throw refuse("This test is still open");
    const { late, drawn } = known.sitting;
    // What was handed in by hand was meant to be final.
    const end = handedIn(known);
    if (end.by === "student" || late?.isCounted !== undefined)
      return { answers: 0, handedIn: end };

    const notAfterNow = (at: Date) =>
      new Date(Math.min(at.getTime(), now.getTime())).toISOString();
    const answers: Record<string, LateAnswer> = { ...late?.answers };
    for (const [number, { given, writtenAt }] of Object.entries(
      input.answers,
    )) {
      const before = known.work.answers[number] ?? null;
      // Code is saved by the exercise itself.
      const isKnown = Boolean(drawn[Number(number) - 1]?.question);
      if (isKnown && JSON.stringify(before) !== JSON.stringify(given))
        answers[number] = { given, writtenAt: notAfterNow(writtenAt) };
    }
    const count = Object.keys(answers).length;
    if (count === 0) return { answers: 0, handedIn: end };
    if (!late && now.getTime() - end.at.getTime() <= GRACE_SECONDS * 1000) {
      const given = Object.fromEntries(
        Object.entries(answers).map(([number, answer]) => [
          number,
          answer.given,
        ]),
      );
      await putAnswers(tx, known.id, given);
      const work = {
        ...known.work,
        answers: { ...known.work.answers, ...given },
      };
      return {
        answers: 0,
        handedIn: handedIn({ ...known, work }),
        isNew: true,
      };
    }
    const lines = [entryOf(now, "lateAnswers", { answers: count })];
    if (input.offlineSince && !late) {
      const ms = now.getTime() - input.offlineSince.getTime();
      const seconds = Math.max(0, Math.round(ms / 1000));
      lines.unshift(entryOf(now, "offline", { seconds }));
    }
    await tx.$executeRaw`
      update submission s
      set sitting = ${withEntries(lines, {
        late: {
          at: now.toISOString(),
          offlineSince: input.offlineSince && notAfterNow(input.offlineSince),
          answers,
        },
      })}
      where s.id = ${known.id}`;
    return { answers: count, handedIn: end };
  });
  if ("isNew" in sent) await markSittings(ctx.db, testId, [input.sittingId]);
  return { answers: sent.answers, handedIn: sent.handedIn };
}

/** Counts late answers, or leaves them out. Both stand in the record. */
export async function decideLate(
  ctx: TRPCContext,
  input: { testId: string; username: string; isCounted: boolean },
): Promise<void> {
  const { testId, username, isCounted } = input;
  const user = requireUser(ctx);
  await requireTestToManage(ctx, testId);
  const student = await ctx.db.user.findUnique({
    where: { username },
    select: { id: true },
  });
  const { sittingId, isNews } = await withLock(
    ctx.db,
    lockOf(testId, student?.id ?? ""),
    async (tx) => {
      const known = await findSitting(tx, testId, username);
      const late = known?.sitting.late;
      if (!known || !late)
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "No late answers found",
        });
      if (late.isCounted === isCounted)
        return { sittingId: known.id, isNews: false };
      if (late.isCounted) throw refuse("These answers are counted already");
      const line = entryOf(
        new Date(),
        isCounted ? "countedLate" : "leftOutLate",
        {
          by: user.name,
        },
      );
      const entries = Object.entries(late.answers);
      const given = Object.fromEntries(
        entries.map(([number, answer]) => [number, answer.given]),
      );
      const withBefore = isCounted
        ? Object.fromEntries(
            entries.map(([number, answer]) => [
              number,
              { ...answer, before: known.work.answers[number] ?? null },
            ]),
          )
        : late.answers;
      await tx.$executeRaw`
        update submission s
        set sitting = ${withEntries([line], {
          late: { ...late, answers: withBefore, isCounted },
        })}
        where s.id = ${known.id}`;
      if (isCounted) await putAnswers(tx, known.id, given);
      return { sittingId: known.id, isNews: true };
    },
  );
  if (!isNews || !student) return;
  if (isCounted) await markSittings(ctx.db, testId, [sittingId]);
  await enqueueAndForget(tellLate, { testId, userId: student.id, isCounted });
}
