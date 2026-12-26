import { TRPCError } from "@trpc/server";

import type { Db } from "@tutly/db";
import type {
  DrawnQuestion,
  Given,
  Mark,
  Outcome,
  QuestionContent,
  QuestionStats,
} from "@tutly/utils/papers";
import { inRollOrder, isEmpty, questionStats } from "@tutly/utils/papers";

import type { TRPCContext } from "../../trpc";
import type { Transaction } from "../idempotency";
import type { Test } from "./access";
import type { Sitting, StoredSitting, Work } from "./sitting";
import type { ShownQuestion } from "./view";
import { requireUser } from "../authorization";
import { withLock } from "../idempotency";
import {
  requireTestToManage,
  requireTestToWatch,
  requireTestToWrite,
} from "./access";
import { closeAndMark, markSittings } from "./mark";
import {
  loadExerciseTitles,
  loadWithAnswers,
  questionIdsOf,
} from "./questions";
import { findSitting, sqlJson } from "./sitting";
import { showParts, showQuestions } from "./view";

/* -------------------------------------------------------------------------- */
/* One student                                                                */
/* -------------------------------------------------------------------------- */

/** What is right, by the places this student saw. */
export type RightAnswer = Given | { accepted: string[][] };

export interface AnsweredQuestion extends ShownQuestion {
  given: Given | null;
  mark: Mark;
  rightAnswer: RightAnswer | null;
  explanation: string | null;
  /** Written by the teacher beside the marks. */
  note: string | null;
}

function showRight(
  question: QuestionContent,
  { order = [], left = [] }: DrawnQuestion,
): RightAnswer | null {
  const { answer } = question;
  if ("right" in answer)
    return order.flatMap((id, place) =>
      answer.right.includes(id) ? [place] : [],
    );
  if ("pairs" in answer)
    return left.map((id) => {
      const place = order.indexOf(answer.pairs[id] ?? "");
      return place < 0 ? null : place;
    });
  if ("blanks" in answer)
    return { accepted: answer.blanks.map((blank) => blank.accepted) };
  if ("accepted" in answer) return answer.accepted[0] ?? null;
  return "sample" in answer ? (answer.sample ?? null) : null;
}

async function answeredQuestions(
  db: Db,
  test: Test,
  { sitting, work }: StoredSitting,
): Promise<AnsweredQuestion[]> {
  const ids = sitting.drawn.flatMap((item) => item.question ?? []);
  const [questions, exercises] = await Promise.all([
    loadWithAnswers(db, ids),
    loadExerciseTitles(db, test.id),
  ]);
  return showQuestions(test.paper, sitting.drawn, questions, exercises).map(
    (shown) => {
      const drawn = sitting.drawn[shown.number - 1]!;
      const question = drawn.question && questions.get(drawn.question);
      return {
        ...shown,
        given: work.answers[shown.number] ?? null,
        mark: sitting.marks?.points[shown.number - 1] ?? null,
        rightAnswer: question ? showRight(question, drawn) : null,
        explanation: (question && question.answer.explanation) || null,
        note: sitting.byHand?.[shown.number]?.note ?? null,
      };
    },
  );
}

/** Marks of each part, in the order of the paper. */
function partMarks(test: Test, { drawn, marks }: Sitting) {
  return test.paper.parts.flatMap(({ id, title }) => {
    const places = drawn.flatMap((item, index) =>
      item.part === id ? [index] : [],
    );
    if (places.length === 0) return [];
    const sum = (of: (index: number) => number) =>
      places.reduce((total, index) => total + of(index), 0);
    return [
      {
        title: title?.trim() ?? null,
        points: sum((index) => marks?.points[index] ?? 0),
        max: sum((index) => drawn[index]!.points),
      },
    ];
  });
}

export interface MyResult {
  total: number;
  max: number;
  parts: { title: string | null; points: number; max: number }[];
  /** `null` until the teacher shows the answers. */
  questions: AnsweredQuestion[] | null;
}

/** For the student, and only what the teacher has released. */
export async function myResult(
  ctx: TRPCContext,
  testId: string,
): Promise<MyResult | null> {
  const { user, test } = await requireTestToWrite(ctx, testId);
  const { marksShownAt, answersShownAt } = test.paper;
  if (!marksShownAt) return null;
  const known = await findSitting(ctx.db, testId, user.username);
  const marks = known?.isHandedIn ? known.sitting.marks : null;
  if (!known || !marks || marks.total === null) return null;
  return {
    total: marks.total,
    max: marks.max,
    parts: partMarks(test, known.sitting),
    questions: answersShownAt
      ? await answeredQuestions(ctx.db, test, known)
      : null,
  };
}

/** The test of one student, with everything, for staff. */
export async function studentTest(
  ctx: TRPCContext,
  { testId, username }: { testId: string; username: string },
) {
  const { test, mentor } = await requireTestToWatch(ctx, testId);
  const enrolment = await ctx.db.enrolledUsers.findFirst({
    where: {
      courseId: test.courseId,
      username,
      ...(mentor && { mentorUsername: mentor }),
    },
    select: { user: { select: { name: true, username: true, image: true } } },
  });
  if (!enrolment)
    throw new TRPCError({ code: "NOT_FOUND", message: "Student not found" });
  const known = await findSitting(ctx.db, testId, username);
  if (!known) return { student: enrolment.user, test: null };
  // The answers of a running test are nobody's business yet.
  const isDone = known.isHandedIn;
  return {
    student: enrolment.user,
    test: {
      sittingId: known.id,
      startedAt: known.startedAt,
      endsAt: known.endsAt,
      handedInAt: isDone ? known.handedInAt : null,
      record: known.sitting.log,
      total: known.sitting.marks?.total ?? null,
      max: known.sitting.marks?.max ?? null,
      parts: showParts(test.paper),
      questions: isDone ? await answeredQuestions(ctx.db, test, known) : null,
    },
  };
}

/* -------------------------------------------------------------------------- */
/* Everybody                                                                  */
/* -------------------------------------------------------------------------- */

interface SatRow {
  id: string;
  username: string;
  isHandedIn: boolean;
  startedAt: Date;
  handedInAt: Date;
  sitting: Sitting;
  answers: Work["answers"];
}

async function loadSat(db: Db, testId: string): Promise<Map<string, SatRow>> {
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

export interface ResultRow {
  username: string;
  name: string;
  image: string | null;
  rollNumber: string;
  section: string | null;
  stand: "handedIn" | "writing" | "absent";
  startedAt: Date | null;
  handedInAt: Date | null;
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
  kind: QuestionContent["kind"] | "EXERCISE";
  text: string;
  options: { text: string; isRight: boolean; chosen: number }[] | null;
}

export interface Results {
  title: string;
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
            username: true,
            name: true,
            image: true,
            profile: { select: { academicDetails: true } },
          },
        },
      },
      distinct: ["username"],
    }),
    loadWithAnswers(ctx.db, questionIdsOf(paper)),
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
        return {
          ...stats,
          item: item.id,
          part: index,
          number: ++number,
          points: item.points,
          question: item.question ?? null,
          exercise: item.exercise ?? null,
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
                }))
              : null,
        };
      }),
    ),
  };
}

/* -------------------------------------------------------------------------- */
/* Marks by a person                                                          */
/* -------------------------------------------------------------------------- */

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
  await markSittings(ctx.db, [sittingId]);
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

/** After a wrong answer was corrected in the question. */
export async function countAgain(
  ctx: TRPCContext,
  testId: string,
): Promise<{ changed: number }> {
  await requireTestToManage(ctx, testId);
  const before = await loadSat(ctx.db, testId);
  const done = [...before.values()].filter(({ isHandedIn }) => isHandedIn);
  await markSittings(
    ctx.db,
    done.map(({ id }) => id),
  );
  const after = await loadSat(ctx.db, testId);
  const changed = done.filter(
    ({ username, sitting }) =>
      after.get(username)?.sitting.marks?.total !== sitting.marks?.total,
  );
  return { changed: changed.length };
}
