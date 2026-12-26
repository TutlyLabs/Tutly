import { randomInt } from "node:crypto";

import type { Prisma } from "@tutly/db/browser";
import { drawPaper } from "@tutly/utils/papers";

import type { StoredPaper } from "../../schemas/papers";
import type { TRPCContext } from "../../trpc";
import type { OpenPaper } from "./write";
import { copyExercise } from "../exercises/store";
import { requireTestToManage } from "./access";
import { loadAsked, loadExerciseTitles, questionIdsOf } from "./questions";
import { showParts, showQuestions } from "./view";

/** As a student would see it. Nothing is stored and nobody sees it. */
export async function tryTest(
  ctx: TRPCContext,
  testId: string,
): Promise<OpenPaper> {
  const { title, paper, minutes } = await requireTestToManage(ctx, testId);
  const [questions, exercises] = await Promise.all([
    loadAsked(ctx.db, questionIdsOf(paper)),
    loadExerciseTitles(ctx.db, testId),
  ]);
  const steps = 2 ** 32;
  const drawn = drawPaper(paper, questions, () => randomInt(steps) / steps);
  const now = new Date();
  return {
    sittingId: "",
    title,
    now,
    endsAt: new Date(now.getTime() + (minutes ?? 60) * 60_000),
    parts: showParts(paper),
    questions: showQuestions(paper, drawn, questions, exercises),
    answers: {},
    later: [],
    watch: {
      leaving: false,
      fullScreen: false,
      noPaste: paper.watch.noPaste,
      oneDevice: paper.watch.oneDevice,
    },
    messages: [],
  };
}

/** A draft with the same questions, for everybody or for those who missed it. */
export async function copyTest(
  ctx: TRPCContext,
  { testId, onlyAbsent }: { testId: string; onlyAbsent: boolean },
): Promise<{ id: string }> {
  const test = await requireTestToManage(ctx, testId);
  const { parts, needs, only, ...rules } = test.paper;
  const absent = onlyAbsent
    ? await ctx.db.enrolledUsers.findMany({
        where: {
          courseId: test.courseId,
          user: { role: "STUDENT" },
          ...(only && { username: { in: only } }),
          submission: { none: { attachmentId: testId } },
        },
        select: { username: true },
        distinct: ["username"],
      })
    : null;

  return ctx.db.$transaction(
    async (tx) => {
      const copy = await tx.attachment.create({
        data: {
          title: test.title,
          details: test.details,
          courseId: test.courseId,
          minutes: test.minutes,
          attachmentType: "TEST",
          submissionMode: "EXTERNAL_LINK",
          maxSubmissions: 1,
        },
        select: { id: true },
      });
      const copied: StoredPaper["parts"] = [];
      for (const part of parts) {
        const items: typeof part.items = [];
        for (const item of part.items)
          items.push(
            item.exercise
              ? {
                  ...item,
                  exercise: (
                    await copyExercise(tx, item.exercise, { partOfId: copy.id })
                  ).id,
                }
              : item,
          );
        copied.push({ ...part, items });
      }
      const { shuffleQuestions, shuffleOptions, severalRight } = rules;
      const paper: StoredPaper = {
        parts: copied,
        needs,
        shuffleQuestions,
        shuffleOptions,
        severalRight,
        exerciseResults: rules.exerciseResults,
        watch: rules.watch,
        // What was corrected once is right the second time.
        corrections: rules.corrections,
        checked: rules.checked,
        messages: [],
        ...(absent && { only: absent.map(({ username }) => username) }),
      };
      await tx.attachment.update({
        where: { id: copy.id },
        data: { paper: paper as unknown as Prisma.InputJsonValue },
        select: { id: true },
      });
      return copy;
    },
    { timeout: 30_000 },
  );
}
