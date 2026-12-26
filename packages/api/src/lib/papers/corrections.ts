import { TRPCError } from "@trpc/server";

import type { StoredPaper } from "../../schemas/papers";
import type { TRPCContext } from "../../trpc";
import type { Test } from "./access";
import type { Changed } from "./mark";
import { withLock } from "../idempotency";
import { loadTest, requireTestToManage } from "./access";
import { markSittings, previewMarks } from "./mark";
import { loadForTest } from "./questions";
import { sqlJson } from "./sitting";

const doneIn = async (ctx: TRPCContext, testId: string) =>
  (
    await ctx.db.submission.findMany({
      where: { attachmentId: testId, status: "SUBMITTED" },
      select: { id: true },
    })
  ).map(({ id }) => id);

/** The question of one item, and only if it has options. */
async function choiceOf(ctx: TRPCContext, test: Test, item: string) {
  const id = test.paper.parts
    .flatMap((part) => part.items)
    .find((entry) => entry.id === item)?.question;
  const question = id && (await loadForTest(ctx.db, test.paper, [id])).get(id);
  if (!id || !question)
    throw new TRPCError({ code: "NOT_FOUND", message: "Question not found" });
  if (!("options" in question.body))
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Only the right option of a question can be changed here",
    });
  return { id, options: question.body.options };
}

/**
 * Another right option, or several that count, for this test alone. The
 * question in the bank and other tests stay as they are. As a preview it only
 * says what would change.
 */
export async function correctAnswer(
  ctx: TRPCContext,
  input: {
    testId: string;
    item: string;
    /** Places in the order of the teacher, from 0. */
    right: number[];
    isPreview: boolean;
  },
): Promise<Changed> {
  const { testId, item, isPreview } = input;
  const test = await requireTestToManage(ctx, testId);
  const { id, options } = await choiceOf(ctx, test, item);
  const right = input.right.map((place) => options[place]?.id);
  if (right.length === 0 || right.some((option) => option === undefined))
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Choose an option of this question",
    });
  const withRight = (
    corrections: StoredPaper["corrections"],
  ): StoredPaper["corrections"] => ({
    ...corrections,
    [id]: right as string[],
  });

  const changed = await previewMarks(
    ctx.db,
    testId,
    withRight(test.paper.corrections),
  );
  if (isPreview) return changed;
  await withLock(ctx.db, ["test", testId], async (tx) => {
    const { paper } = await loadTest(tx, testId);
    await tx.$executeRaw`
      update "Attachment"
      set paper = paper
        || ${sqlJson({ corrections: withRight(paper.corrections) })}
      where id = ${testId}`;
  });
  await markSittings(ctx.db, testId, await doneIn(ctx, testId));
  return changed;
}

/** A teacher has looked at it, and the answer is right as it is. */
export async function keepAnswer(
  ctx: TRPCContext,
  { testId, item }: { testId: string; item: string },
): Promise<void> {
  const test = await requireTestToManage(ctx, testId);
  const { id } = await choiceOf(ctx, test, item);
  await withLock(ctx.db, ["test", testId], async (tx) => {
    const { paper } = await loadTest(tx, testId);
    const checked = [...new Set([...paper.checked, id])];
    await tx.$executeRaw`
      update "Attachment" set paper = paper || ${sqlJson({ checked })}
      where id = ${testId}`;
  });
}

/** After a question was corrected in the bank. */
export async function countAgain(
  ctx: TRPCContext,
  { testId, isPreview }: { testId: string; isPreview: boolean },
): Promise<Changed> {
  await requireTestToManage(ctx, testId);
  const changed = await previewMarks(ctx.db, testId);
  if (!isPreview) await markSittings(ctx.db, testId, await doneIn(ctx, testId));
  return changed;
}
