import type { LogEntry, TestStage } from "@tutly/utils/papers";
import { resolveClientIp } from "@tutly/auth/client-ip";
import { endFor, fullMarks, questionCount, stageOf } from "@tutly/utils/papers";

import type { TRPCContext } from "../../trpc";
import type { HandedIn } from "./sitting";
import { requireTestToWrite } from "./access";
import { isInNetworks } from "./network";
import { findSitting, handedIn } from "./sitting";

export interface TestFront {
  id: string;
  title: string;
  details: string | null;
  course: { id: string; title: string };
  /** Who reads the test and decides. */
  teacher: { id: string; name: string; image: string | null };
  opensAt: Date;
  /** The last moment to start. */
  closesAt: Date;
  /** Whoever starts later has less time. */
  fullTimeUntil: Date;
  /** The latest end for this student. */
  latestEnd: Date;
  /** With the extra time of this student. `null`: until the test closes. */
  minutes: number | null;
  questions: number;
  /** In hundredths. */
  marks: number;
  parts: { title: string | null; questions: number; marks: number }[];
  /** Code is easier on a computer. */
  hasCode: boolean;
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
  /** Whether the test can be opened from where the student is now. */
  isInNetwork: boolean;
  now: Date;
  stage: TestStage;
  startedAt: Date | null;
  endsAt: Date | null;
  handedIn: HandedIn | null;
  /** Answers that came after the end, and what a teacher decided. */
  late: { answers: number; isCounted: boolean | null } | null;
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
    teacher: {
      id: course.createdById,
      name: course.createdBy.name,
      image: course.createdBy.image,
    },
    ...times,
    fullTimeUntil:
      times.minutes === null
        ? times.opensAt
        : new Date(times.closesAt.getTime() - times.minutes * 60_000),
    latestEnd: endFor(times, times.closesAt, extra),
    minutes: times.minutes === null ? null : times.minutes + extra,
    questions: questionCount(paper),
    marks: fullMarks(paper),
    parts: paper.parts.map((part) => ({
      title: part.title?.trim() ?? null,
      questions: questionCount({ parts: [part] }),
      marks: fullMarks({ parts: [part] }),
    })),
    hasCode: paper.parts.some((part) =>
      part.items.some((item) => item.exercise),
    ),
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
    isInNetwork: isInNetworks(
      resolveClientIp(ctx.headers),
      paper.watch.networks,
    ),
    now,
    stage,
    startedAt: sitting?.startedAt ?? null,
    endsAt: sitting?.endsAt ?? null,
    handedIn: isDone
      ? handedIn(
          sitting.isHandedIn
            ? sitting
            : { ...sitting, handedInAt: sitting.endsAt },
        )
      : null,
    late:
      isDone && sitting.sitting.late
        ? {
            answers: Object.keys(sitting.sitting.late.answers).length,
            isCounted: sitting.sitting.late.isCounted ?? null,
          }
        : null,
    record: isDone ? sitting.sitting.log : null,
  };
}
