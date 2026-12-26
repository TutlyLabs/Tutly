import type { Db } from "@tutly/db";
import type {
  Mark,
  Outcome,
  QuestionContent,
  QuestionStats,
} from "@tutly/utils/papers";
import { inRollOrder, isEmpty, questionStats } from "@tutly/utils/papers";

import type { TRPCContext } from "../../trpc";
import type { Sitting, Work } from "./sitting";
import { requireTestToWatch } from "./access";
import { closeAndMark } from "./mark";
import { loadExerciseTitles, loadForTest, questionIdsOf } from "./questions";
import { showParts } from "./view";

interface SatRow {
  id: string;
  username: string;
  isHandedIn: boolean;
  startedAt: Date;
  handedInAt: Date;
  sitting: Sitting;
  answers: Work["answers"];
}

export async function loadSat(
  db: Db,
  testId: string,
): Promise<Map<string, SatRow>> {
  const rows = await db.submission.findMany({
    where: { attachmentId: testId },
    select: {
      id: true,
      status: true,
      createdAt: true,
      submissionDate: true,
      data: true,
      sitting: true,
      enrolledUser: { select: { username: true } },
    },
    orderBy: { createdAt: "desc" },
  });
  return new Map(
    rows.flatMap((row) =>
      row.sitting
        ? [
            [
              row.enrolledUser.username,
              {
                id: row.id,
                username: row.enrolledUser.username,
                isHandedIn: row.status === "SUBMITTED",
                startedAt: row.createdAt,
                handedInAt: row.submissionDate,
                sitting: row.sitting as unknown as Sitting,
                answers: (row.data as Partial<Work> | null)?.answers ?? {},
              },
            ] as const,
          ]
        : [],
    ),
  );
}

const textIn = (details: unknown, key: string): string | null => {
  const value = (details as Record<string, unknown> | null)?.[key];
  return typeof value === "string" && value.trim() ? value.trim() : null;
};

function lateOf(sitting?: Sitting): ResultRow["late"] {
  if (!sitting?.late) return null;
  const { isCounted } = sitting.late;
  if (isCounted === undefined) return "undecided";
  return isCounted ? "counted" : "leftOut";
}

export interface ResultRow {
  id: string;
  username: string;
  name: string;
  image: string | null;
  rollNumber: string;
  section: string | null;
  stand: "handedIn" | "writing" | "absent";
  startedAt: Date | null;
  handedInAt: Date | null;
  /** Answers came after the end, and what was decided about them. */
  late: "undecided" | "counted" | "leftOut" | null;
  /** In hundredths. `null` while something is unread. */
  total: number | null;
  /** By item of the paper. An item that was not drawn is missing. */
  points: Record<string, Mark>;
}

export interface ResultQuestion extends QuestionStats {
  item: string;
  part: number;
  /** Its place in the paper of the teacher, from 1. */
  number: number;
  points: number;
  question: string | null;
  exercise: string | null;
  /** A good answer to a text, for reading the others. */
  sample: string | null;
  kind: QuestionContent["kind"] | "EXERCISE";
  text: string;
  options:
    | {
        text: string;
        isRight: boolean;
        chosen: number;
        /** Most of the best students chose this one. */
        isPreferred: boolean;
      }[]
    | null;
}

export interface Results {
  title: string;
  /** Sees the own students, and leaves decisions to the teachers. */
  isMentor: boolean;
  /** The names of the parts. */
  parts: (string | null)[];
  course: { id: string; title: string };
  closesAt: Date | null;
  marksShownAt: string | null;
  answersShownAt: string | null;
  max: number;
  handedIn: number;
  absent: number;
  writing: number;
  /** Answers that a person still has to read. */
  unread: number;
  /** Students whose late answers wait for a decision. */
  late: number;
  average: number | null;
  /** In the order of the roll numbers. */
  rows: ResultRow[];
  questions: ResultQuestion[];
}

function outcomesByItem(sat: SatRow[]): Map<string, Outcome[]> {
  const byItem = new Map<string, Outcome[]>();
  for (const { sitting, answers } of sat) {
    const { drawn, marks } = sitting;
    const reached = (marks?.points ?? []).reduce<number>(
      (sum, mark) => sum + (mark ?? 0),
      0,
    );
    drawn.forEach((item, index) => {
      const given = answers[index + 1];
      const chosen =
        item.order && !item.left && Array.isArray(given)
          ? given.flatMap((place) =>
              typeof place === "number" ? (item.order![place] ?? []) : [],
            )
          : undefined;
      const list = byItem.get(item.item) ?? [];
      list.push({
        points: marks?.points[index] ?? null,
        max: item.points,
        isEmpty: isEmpty(given),
        chosen,
        overall: marks?.max ? reached / marks.max : 0,
      });
      byItem.set(item.item, list);
    });
  }
  return byItem;
}

export async function testResults(
  ctx: TRPCContext,
  testId: string,
): Promise<Results> {
  const { test, mentor } = await requireTestToWatch(ctx, testId);
  const { paper, course } = test;
  await closeAndMark(ctx.db, { testId });

  const [sat, enrolments, questions, exercises] = await Promise.all([
    loadSat(ctx.db, testId),
    ctx.db.enrolledUsers.findMany({
      where: {
        courseId: test.courseId,
        user: { role: "STUDENT" },
        ...(mentor && { mentorUsername: mentor }),
      },
      select: {
        user: {
          select: {
            id: true,
            username: true,
            name: true,
            image: true,
            profile: { select: { academicDetails: true } },
          },
        },
      },
      distinct: ["username"],
    }),
    loadForTest(ctx.db, paper, questionIdsOf(paper)),
    loadExerciseTitles(ctx.db, testId),
  ]);

  const isMeant = (username: string) =>
    !paper.only || paper.only.includes(username) || sat.has(username);
  const rows = enrolments
    .filter(({ user }) => isMeant(user.username))
    .map(({ user: { profile, ...user } }): ResultRow => {
      const own = sat.get(user.username);
      const details = profile?.academicDetails;
      return {
        ...user,
        rollNumber: textIn(details, "rollNumber") ?? user.username,
        section: textIn(details, "section"),
        stand: !own ? "absent" : own.isHandedIn ? "handedIn" : "writing",
        startedAt: own?.startedAt ?? null,
        handedInAt: own?.isHandedIn ? own.handedInAt : null,
        late: lateOf(own?.sitting),
        total: own?.sitting.marks?.total ?? null,
        points: Object.fromEntries(
          (own?.sitting.marks?.points ?? []).map((mark, index) => [
            own!.sitting.drawn[index]!.item,
            mark,
          ]),
        ),
      };
    });

  const done = rows.flatMap(({ username }) => {
    const own = sat.get(username);
    return own?.isHandedIn ? [own] : [];
  });
  const outcomes = outcomesByItem(done);
  const totals = rows.flatMap(({ total }) => total ?? []);
  let number = 0;
  return {
    title: test.title,
    isMentor: mentor !== null,
    parts: showParts(paper),
    course: { id: course.id, title: course.title },
    closesAt: test.closesAt,
    marksShownAt: paper.marksShownAt ?? null,
    answersShownAt: paper.answersShownAt ?? null,
    max: done[0]?.sitting.marks?.max ?? 0,
    handedIn: done.length,
    absent: rows.filter(({ stand }) => stand === "absent").length,
    writing: rows.filter(({ stand }) => stand === "writing").length,
    unread: done.reduce(
      (sum, { sitting }) =>
        sum +
        (sitting.marks?.points.filter((mark) => mark === null).length ?? 0),
      0,
    ),
    late: rows.filter(({ late }) => late === "undecided").length,
    average:
      totals.length === 0
        ? null
        : Math.round(
            totals.reduce((sum, total) => sum + total, 0) / totals.length,
          ),
    rows: inRollOrder(rows, (row) => row.rollNumber),
    questions: paper.parts.flatMap((part, index) =>
      part.items.map((item): ResultQuestion => {
        const question = item.question && questions.get(item.question);
        const right =
          question && "right" in question.answer ? question.answer.right : [];
        const stats = questionStats(outcomes.get(item.id) ?? [], right);
        const isChecked = paper.checked.includes(item.question ?? "");
        return {
          ...stats,
          note: isChecked && stats.note === "CHECK_ANSWER" ? null : stats.note,
          item: item.id,
          part: index,
          number: ++number,
          points: item.points,
          question: item.question ?? null,
          exercise: item.exercise ?? null,
          sample:
            question && "sample" in question.answer
              ? (question.answer.sample ?? null)
              : null,
          kind: question ? question.kind : item.exercise ? "EXERCISE" : "TEXT",
          text: question
            ? question.text
            : (exercises.get(item.exercise ?? "") ?? ""),
          options:
            question && "options" in question.body
              ? question.body.options.map(({ id, text }) => ({
                  text,
                  isRight: right.includes(id),
                  chosen: stats.chosen[id] ?? 0,
                  isPreferred: stats.preferred === id,
                }))
              : null,
        };
      }),
    ),
  };
}
