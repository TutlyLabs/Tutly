import { TRPCError } from "@trpc/server";

import type { Db } from "@tutly/db";

import type { OneWork, OwnWork, WorkItem } from "../schemas/student-work";
import type { Learner } from "./home/own-course";
import { lastHandIn, lastMark } from "./home/lately";
import { inOrderToDo } from "./home/next-up";
import {
  enrolledCourses,
  latestTests,
  PERSON,
  readCourse,
} from "./home/own-course";
import {
  addMarks,
  averageMark,
  isLeftToMentor,
  POINT_FIELDS,
} from "./student-work";
import { readTestNames } from "./test-names";
import { TEST_RUNNER_SOURCE } from "./test-run-scoring";

type Work = Awaited<ReturnType<typeof readCourse>>["work"][number];
type Tests = Awaited<ReturnType<typeof latestTests>>;

const isTodo = ({ status }: Work) => status.kind === "todo";

const toItem = (work: Work, courseId: string, tests: Tests): WorkItem => ({
  id: work.id,
  title: work.title,
  courseId,
  classNumber: work.classNumber,
  status: work.status,
  addedAt: work.createdAt,
  dueDate: work.dueDate,
  handedInAt: lastHandIn(work)?.at ?? null,
  markedAt: lastMark(work)?.at ?? null,
  tests: tests.get(work.id) ?? null,
});

const newestFirst = (a: Date | null, b: Date | null) =>
  (b?.getTime() ?? 0) - (a?.getTime() ?? 0);

/** Every assignment of a student. A course that is over leaves nothing to do. */
export async function ownWork(
  db: Db,
  learner: Learner,
  now = new Date(),
): Promise<OwnWork> {
  const all = await enrolledCourses(db, learner.username, now);
  const hasRunning = all.some(({ isOver }) => !isOver);
  const courses = await Promise.all(
    all.map(async (course) => {
      const { work } = await readCourse(db, learner, course, now);
      const isDone = hasRunning && course.isOver;
      return {
        ...course,
        work: isDone ? work.filter((item) => !isTodo(item)) : work,
      };
    }),
  );
  const work = courses.flatMap((course) =>
    course.work.map((item) => ({ ...item, inCourse: course.id })),
  );
  const todo = inOrderToDo(work.filter(isTodo), now);
  const tests = await latestTests(
    db,
    learner.username,
    todo.map(({ id }) => id),
  );
  const itemsOf = (list: typeof work) =>
    list.map((item) => toItem(item, item.inCourse, tests));
  const ofKind = (kind: Work["status"]["kind"]) =>
    itemsOf(work.filter(({ status }) => status.kind === kind));
  return {
    courses: courses
      .filter((course) => course.work.length > 0)
      .map(({ id, title, work: own }) => ({
        id,
        title,
        work: own.length,
        handedIn: own.filter((item) => !isTodo(item)).length,
      })),
    items: [
      ...itemsOf(todo),
      ...ofKind("waiting").sort((a, b) =>
        newestFirst(a.handedInAt, b.handedInAt),
      ),
      ...ofKind("marked").sort((a, b) => newestFirst(a.markedAt, b.markedAt)),
    ],
    average: averageMark(work.map(({ status }) => status)),
  };
}

const notFound = () =>
  new TRPCError({ code: "NOT_FOUND", message: "Assignment not found" });

const attemptsAt = (db: Db, username: string, attachmentId: string) =>
  db.submission.findMany({
    where: { attachmentId, enrolledUser: { username } },
    orderBy: [{ submissionDate: "desc" }, { id: "desc" }],
    select: {
      id: true,
      status: true,
      submissionDate: true,
      submissionLink: true,
      overallFeedback: true,
      points: { select: POINT_FIELDS },
      review: {
        select: {
          status: true,
          reviewedAt: true,
          feedback: true,
          reviewer: { select: PERSON },
        },
      },
    },
  });

type Attempt = Awaited<ReturnType<typeof attemptsAt>>[number];

function marksOf({ points, review }: Attempt) {
  if (points.length === 0 || isLeftToMentor({ points, review })) return null;
  const tests = points.filter(({ category }) => category === "TESTS");
  const mentor = points.filter(({ category }) => category !== "TESTS");
  const saved = Math.max(...points.map((p) => p.updatedAt.getTime()));
  return {
    ...addMarks(points),
    at: review?.reviewedAt ?? new Date(saved),
    by: review?.reviewer ?? null,
    tests: tests.length > 0 ? addMarks(tests) : null,
    mentor: mentor.length > 0 ? addMarks(mentor) : null,
  };
}

/** The same sentence can be stored with the hand-in and with its review. */
function wordsOf({ overallFeedback, points, review }: Attempt) {
  const written = [
    overallFeedback,
    review?.feedback,
    ...points
      .filter(({ source }) => source !== TEST_RUNNER_SOURCE)
      .map(({ feedback }) => feedback),
  ];
  return [
    ...new Set(written.map((text) => text?.trim() ?? "").filter(Boolean)),
  ];
}

/** One assignment as its student sees it. */
export async function ownAssignment(
  db: Db,
  learner: Learner,
  assignmentId: string,
  now = new Date(),
): Promise<OneWork> {
  const row = await db.attachment.findFirst({
    where: { id: assignmentId, attachmentType: "ASSIGNMENT" },
    select: {
      id: true,
      title: true,
      details: true,
      detailsJson: true,
      link: true,
      submissionMode: true,
      maxSubmissions: true,
      testNames: true,
      createdAt: true,
      dueDate: true,
      courseId: true,
      class: { select: { id: true, title: true, courseId: true } },
    },
  });
  const courseId = row?.courseId ?? row?.class?.courseId;
  const courses = await enrolledCourses(db, learner.username, now);
  const course = courses.find(({ id }) => id === courseId);
  if (!row || !course) throw notFound();

  const [{ work, classes }, tries, withProject] = await Promise.all([
    readCourse(db, learner, course, now),
    attemptsAt(db, learner.username, row.id),
    // The project itself is large, and holds the hidden tests.
    db.attachment.count({
      where: { id: row.id, sandboxTemplate: { not: null } },
    }),
  ]);
  const others = work.filter(({ id }) => id !== row.id);
  const [next] = inOrderToDo(others.filter(isTodo), now);
  const tests = await latestTests(db, learner.username, next ? [next.id] : []);
  const cls = classes.find(({ id }) => id === row.class?.id);

  return {
    id: row.id,
    title: row.title,
    details: row.details?.trim() ? row.details : null,
    detailsJson: row.detailsJson,
    link: row.link?.trim() ? row.link : null,
    mode: row.submissionMode,
    hasProject: withProject > 0,
    addedAt: row.createdAt,
    dueDate: row.dueDate,
    course: { id: course.id, title: course.title },
    class: cls
      ? {
          id: cls.id,
          title: cls.title,
          number: cls.number,
          heldAt: cls.date,
          hasRecording: cls.hasVideo,
        }
      : null,
    mentor: course.mentor,
    hasStarted: tries.length > 0,
    draftId: tries.some(({ status }) => status === "SUBMITTED")
      ? null
      : (tries[0]?.id ?? null),
    maxAttempts: row.maxSubmissions ?? 1,
    attempts: tries
      .filter(({ status }) => status === "SUBMITTED")
      .map((attempt) => ({
        id: attempt.id,
        handedInAt: attempt.submissionDate,
        link: attempt.submissionLink,
        marks: marksOf(attempt),
        words: wordsOf(attempt),
      })),
    testNames: readTestNames(row.testNames).tests,
    next: next ? toItem(next, course.id, tests) : null,
    alsoWaiting: others
      .filter(({ status }) => status.kind === "waiting")
      .map((item) => ({
        id: item.id,
        title: item.title,
        handedInAt: lastHandIn(item)?.at ?? null,
      }))
      .sort((a, b) => newestFirst(a.handedInAt, b.handedInAt))
      .slice(0, 3),
  };
}
