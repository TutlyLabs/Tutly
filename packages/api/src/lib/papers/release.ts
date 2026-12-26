import { TRPCError } from "@trpc/server";

import type { TRPCContext } from "../../trpc";
import { enqueueAndForget } from "../../jobs/enqueue";
import { tellMarks } from "../../jobs/tell-marks";
import { withLock } from "../idempotency";
import { requireTestToManage } from "./access";
import { closeAndMark } from "./mark";
import { publishTotals, SOURCE } from "./totals";

const refuse = (message: string) =>
  new TRPCError({ code: "CONFLICT", message });

const plural = (count: number, one: string, many: string) =>
  `${count} ${count === 1 ? one : many}`;

/** Marks first, answers when the teacher wants. Both can be taken back. */
export async function releaseResults(
  ctx: TRPCContext,
  input: { testId: string; marks: boolean; answers: boolean },
): Promise<void> {
  const { testId, marks, answers } = input;
  const test = await requireTestToManage(ctx, testId);
  if (answers && !marks)
    throw refuse("Answers can only be shown together with the marks");
  const now = new Date();

  if (marks) {
    if (!test.closesAt || test.closesAt > now)
      throw refuse("The test is still open");
    await closeAndMark(ctx.db, { testId, now });
    const [open] = await ctx.db.$queryRaw<
      { writing: number; unread: number; late: number }[]
    >`
      select (count(*) filter (where s.status = 'IN_PROGRESS'))::int as writing,
        (count(*) filter (where s.status = 'SUBMITTED'
          and jsonb_typeof(s.sitting->'marks'->'total') is distinct from 'number'
        ))::int as unread,
        (count(*) filter (where s.sitting->'late' is not null
          and s.sitting->'late'->'isCounted' is null))::int as late
      from submission s
      where s."attachmentId" = ${testId} and s.sitting is not null`;
    if (open?.writing)
      throw refuse(
        `${plural(open.writing, "student is", "students are")} still writing`,
      );
    if (open?.late)
      throw refuse(
        `${plural(open.late, "student", "students")} with answers that came late and wait for you`,
      );
    if (open?.unread)
      throw refuse(
        `${plural(open.unread, "test", "tests")} with answers that nobody has read yet`,
      );
  }

  const isFirst = marks && !test.paper.marksShownAt;
  await withLock(ctx.db, ["test", testId], async (tx) => {
    const shown = {
      ...(marks && {
        marksShownAt: test.paper.marksShownAt ?? now.toISOString(),
      }),
      ...(answers && {
        answersShownAt: test.paper.answersShownAt ?? now.toISOString(),
      }),
    };
    await tx.$executeRaw`
      update "Attachment"
      set paper = (paper - 'marksShownAt' - 'answersShownAt')
        || ${JSON.stringify(shown)}::jsonb
      where id = ${testId}`;
    if (marks) await publishTotals(tx, testId);
    else
      await tx.point.deleteMany({
        where: { source: SOURCE, submissions: { attachmentId: testId } },
      });
  });
  if (isFirst) await enqueueAndForget(tellMarks, { testId }, { key: testId });
}
