import { TRPCError } from "@trpc/server";

import type { Db } from "@tutly/db";
import type {
  DrawnQuestion,
  Given,
  Mark,
  QuestionContent,
} from "@tutly/utils/papers";
import { markAnswer } from "@tutly/utils/papers";

import type { TRPCContext } from "../../trpc";
import type { Test } from "./access";
import type { Sitting, StoredSitting } from "./sitting";
import type { ShownQuestion } from "./view";
import { requireTestToWatch, requireTestToWrite } from "./access";
import { loadExerciseTitles, loadForTest } from "./questions";
import { findSitting, handedIn } from "./sitting";
import { showParts, showQuestions } from "./view";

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
    loadForTest(db, test.paper, ids),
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

export interface LateAnswers {
  at: Date;
  offlineSince: Date | null;
  /** `null` until a teacher has decided. */
  isCounted: boolean | null;
  answers: {
    number: number;
    before: Given | null;
    given: Given | null;
    writtenAt: Date;
    /** In hundredths, without and with the late answer. */
    markBefore: Mark;
    markWith: Mark;
  }[];
}

/** What came after the end, and what it would change. */
async function lateAnswers(
  db: Db,
  { paper }: Test,
  { sitting, work }: StoredSitting,
): Promise<LateAnswers | null> {
  const { late, drawn } = sitting;
  if (!late) return null;
  const questions = await loadForTest(
    db,
    paper,
    drawn.flatMap((item) => item.question ?? []),
  );
  return {
    at: new Date(late.at),
    offlineSince: late.offlineSince ? new Date(late.offlineSince) : null,
    isCounted: late.isCounted ?? null,
    answers: Object.entries(late.answers).flatMap(([number, answer]) => {
      const item = drawn[Number(number) - 1];
      const question = item?.question && questions.get(item.question);
      if (!item || !question) return [];
      const before =
        answer.before === undefined
          ? (work.answers[number] ?? null)
          : answer.before;
      const mark = (given: Given | null) =>
        markAnswer(question, item, given, paper.severalRight);
      return [
        {
          number: Number(number),
          before,
          given: answer.given,
          writtenAt: new Date(answer.writtenAt),
          markBefore: mark(before),
          markWith: mark(answer.given),
        },
      ];
    }),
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
    select: {
      user: { select: { id: true, name: true, username: true, image: true } },
    },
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
      handedIn: isDone ? handedIn(known) : null,
      late: await lateAnswers(ctx.db, test, known),
      record: known.sitting.log,
      total: known.sitting.marks?.total ?? null,
      max: known.sitting.marks?.max ?? null,
      parts: showParts(test.paper),
      questions: isDone ? await answeredQuestions(ctx.db, test, known) : null,
    },
  };
}
