import type { LogEntry, TestStage } from "@tutly/utils/papers";
import { fullMarks, questionCount, stageOf } from "@tutly/utils/papers";

import type { TRPCContext } from "../../trpc";
import { requireTestToWrite } from "./access";
import { findSitting } from "./sitting";

export interface TestFront {
  id: string;
  title: string;
  details: string | null;
  course: { id: string; title: string };
  opensAt: Date;
  closesAt: Date;
  /** With the extra time of this student. `null`: until the test closes. */
  minutes: number | null;
  questions: number;
  /** In hundredths. */
  marks: number;
  /** Marks are taken away for a wrong choice somewhere. */
  hasMinus: boolean;
  /** What is noticed or stopped, to be read before the start. */
  watch: {
    leaving: boolean;
    fullScreen: boolean;
    noPaste: boolean;
    oneDevice: boolean;
    oneNetwork: boolean;
  };
  /** The record is deleted after so many days. */
  recordDays: number;
  now: Date;
  stage: TestStage;
  endsAt: Date | null;
  handedInAt: Date | null;
  /** The student's own record, once the test is handed in. */
  record: LogEntry[] | null;
}

/** What a student sees around the test: before the start and afterwards. */
export async function testFront(
  ctx: TRPCContext,
  testId: string,
): Promise<TestFront> {
  const { user, test, times } = await requireTestToWrite(ctx, testId);
  const { paper, course } = test;
  const now = new Date();
  const sitting = await findSitting(ctx.db, test.id, user.username);
  const stage = stageOf(times, sitting, now);
  const extra = paper.needs[user.username]?.extraMinutes ?? 0;
  const isDone = sitting !== null && stage === "handedIn";
  return {
    id: test.id,
    title: test.title,
    details: test.details,
    course: { id: course.id, title: course.title },
    ...times,
    minutes: times.minutes === null ? null : times.minutes + extra,
    questions: questionCount(paper),
    marks: fullMarks(paper),
    hasMinus: paper.parts.some((part) => Boolean(part.wrong)),
    watch: {
      leaving:
        paper.watch.leaving && !paper.needs[user.username]?.ignoreLeaving,
      fullScreen: paper.watch.fullScreen,
      noPaste: paper.watch.noPaste,
      oneDevice: paper.watch.oneDevice,
      oneNetwork: paper.watch.networks.length > 0,
    },
    recordDays: course.createdBy.organization?.testLogDays ?? 90,
    now,
    stage,
    endsAt: sitting?.endsAt ?? null,
    handedInAt: isDone
      ? new Date(
          Math.min(sitting.handedInAt.getTime(), sitting.endsAt.getTime()),
        )
      : null,
    record: isDone ? sitting.sitting.log : null,
  };
}
