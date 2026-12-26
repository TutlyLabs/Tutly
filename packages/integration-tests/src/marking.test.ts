import { beforeEach, describe, expect, it } from "vitest";

import { db } from "@tutly/db";

import type { TestUser } from "./harness/factories";
import type { Api } from "./harness/session";
import { addClass, createRoom, DAY } from "./harness/course";
import { expectDenied, expectError } from "./harness/expect";
import {
  createAssignment,
  createClassroom,
  createSubmission,
} from "./harness/factories";
import { as } from "./harness/session";

const daysAgo = (days: number) => new Date(Date.now() - days * DAY);

let room: Awaited<ReturnType<typeof createRoom>>;
let mentor: Api;
let instructor: Api;
let work: Awaited<ReturnType<typeof createAssignment>>;

beforeEach(async () => {
  room = await createRoom();
  mentor = await as(room.mentor);
  instructor = await as(room.instructor);
  const cls = await addClass(room.course, daysAgo(40), { title: "session-21" });
  work = await createAssignment(cls, { title: "Assignment 14" });
});

const PASSED = "AUTO_SCORED" as const;
const FAILED = "NEEDS_REVIEW" as const;

/** What the runner leaves behind. */
async function testRun(id: string, status: typeof PASSED | typeof FAILED) {
  const passed = status === PASSED ? 6 : 4;
  await db.submissionTestRun.create({
    data: {
      submissionId: id,
      assignmentId: work.id,
      status: status === PASSED ? "PASSED" : "FAILED",
      trigger: "auto-submit",
      visiblePassed: passed,
      visibleTotal: 6,
    },
  });
  await db.point.create({
    data: {
      submissionId: id,
      category: "TESTS",
      score: passed,
      maxScore: 6,
      source: "runner-orchestrator",
    },
  });
  await db.submissionReview.create({
    data: { submissionId: id, assignmentId: work.id, status },
  });
}

async function handIn(
  who: "enrollment" | "classmateEnrollment",
  days: number,
  run?: typeof PASSED | typeof FAILED,
) {
  const { id } = await createSubmission(room[who], work);
  await db.submission.update({
    where: { id },
    data: { submissionDate: daysAgo(days) },
  });
  if (run) await testRun(id, run);
  return id;
}

const statusFor = async (user: TestUser) =>
  (await (await as(user)).studentWork.list()).items[0]?.status;

describe("marking", () => {
  it("leaves what passed every test, and gives failed tests to the mentor", async () => {
    const failed = await handIn("enrollment", 3, FAILED);
    await handIn("classmateEnrollment", 2, PASSED);

    const { items, total } = await instructor.marking.list({ tab: "toMark" });
    expect(total).toBe(1);
    expect(items[0]).toMatchObject({
      id: failed,
      person: { id: room.student.id },
      work: { title: "Assignment 14", classNumber: 21 },
      tests: { passed: 4, total: 6 },
    });
    expect(await instructor.marking.list({ tab: "marked" })).toMatchObject({
      total: 1,
      items: [{ isByTests: true, own: null, tests: { passed: 6, total: 6 } }],
    });
    expect(await instructor.marking.overview()).toMatchObject({
      toMark: 1,
      marked: 1,
      older: 0,
      piles: [{ id: work.id, toMark: 1, marked: 1, handedIn: 2 }],
    });
    expect(await instructor.menu.staff()).toMatchObject({ toMark: 1 });
    expect(await statusFor(room.student)).toEqual({ kind: "waiting" });
    expect(await statusFor(room.classmate)).toMatchObject({ kind: "marked" });
  });

  it("saves the mark, the sentence and who gave it", async () => {
    const submissionId = await handIn("enrollment", 3, FAILED);
    await mentor.marking.save({ submissionId, score: 8, words: "Clean code" });

    expect(await mentor.menu.staff()).toMatchObject({ toMark: 0 });
    const queue = await mentor.marking.queue({ assignmentId: work.id });
    expect(queue).toMatchObject({
      work: { title: "Assignment 14", classNumber: 21 },
      items: [
        {
          id: submissionId,
          isMarked: true,
          isByTests: false,
          own: 8,
          byTests: { score: 4, maxScore: 6 },
          words: "Clean code",
        },
      ],
      sentences: ["Clean code"],
    });
    const { own } = await mentor.marking.overview();
    expect(own).toMatchObject({ recently: 1, average: 8, waitingSince: null });
    const { attempts } = await (
      await as(room.student)
    ).studentWork.one({ assignmentId: work.id });
    expect(attempts[0]).toMatchObject({
      marks: { score: 12, maxScore: 16, by: { id: room.mentor.id } },
      words: ["Clean code"],
    });

    await mentor.marking.save({ submissionId, score: null, words: "" });
    expect(await mentor.menu.staff()).toMatchObject({ toMark: 1 });
    expect(await statusFor(room.student)).toEqual({ kind: "waiting" });
  });

  it("puts one mark in place of points in several categories", async () => {
    const submissionId = await handIn("enrollment", 3, FAILED);
    await db.point.createMany({
      data: [
        { submissionId, category: "OTHER", score: 9 },
        { submissionId, category: "STYLING", score: 7 },
        { submissionId, category: "RESPOSIVENESS", score: 6 },
      ],
    });
    const points = () =>
      db.point.findMany({
        where: { submissionId },
        select: { category: true, score: true },
        orderBy: { category: "asc" },
      });
    const [item] = (await mentor.marking.queue({ assignmentId: work.id }))
      .items;
    expect(item).toMatchObject({ own: 22, isMarked: true });

    await mentor.marking.save({ submissionId, words: "Clean code" });
    expect(await points()).toHaveLength(4);

    await mentor.marking.save({ submissionId, score: 8, words: "" });
    const tests = { category: "TESTS", score: 4 };
    expect(await points()).toEqual([{ category: "OTHER", score: 8 }, tests]);

    await mentor.marking.save({ submissionId, score: null, words: "" });
    expect(await points()).toEqual([tests]);
    expect(await mentor.menu.staff()).toMatchObject({ toMark: 1 });
  });

  it("knows that work from the browser editor is a project", async () => {
    await handIn("enrollment", 3);
    const hasProject = async () =>
      (await mentor.marking.queue({ assignmentId: work.id })).work.hasProject;
    for (const [submissionMode, expected] of [
      ["SANDBOX", true],
      ["EXTERNAL_LINK", false],
    ] as const) {
      await db.attachment.update({
        where: { id: work.id },
        data: { submissionMode, sandboxTemplate: null },
      });
      expect(await hasProject()).toBe(expected);
    }
  });

  it("counts nothing that has waited for more than a month", async () => {
    await handIn("enrollment", 45);
    expect(await mentor.marking.overview()).toMatchObject({
      toMark: 0,
      older: 1,
      piles: [],
    });
    expect((await mentor.marking.list({ tab: "older" })).total).toBe(1);
    expect((await mentor.marking.list({ tab: "toMark" })).total).toBe(0);
  });

  it("shows a mentor the own students only", async () => {
    const own = await handIn("enrollment", 3);
    const other = await handIn("classmateEnrollment", 2);
    const { items } = await mentor.marking.queue({ assignmentId: work.id });
    expect(items.map(({ id }) => id)).toEqual([own]);
    expect((await mentor.marking.list({ tab: "toMark" })).total).toBe(1);
    const all = await instructor.marking.list({
      tab: "toMark",
      search: room.classmate.username.toLowerCase(),
    });
    expect(all.items.map(({ id }) => id)).toEqual([other]);
    await expectDenied(
      mentor.marking.save({ submissionId: other, score: 1, words: "" }),
    );
  });

  it("is closed to students, and to staff of another college", async () => {
    const submissionId = await handIn("enrollment", 3);
    const student = await as(room.student);
    const elsewhere = await as((await createClassroom()).instructor);
    const calls = [student, elsewhere].flatMap(({ marking }) => [
      marking.queue({ assignmentId: work.id }),
      marking.save({ submissionId, score: 10, words: "" }),
    ]);
    await Promise.all(calls.map((call) => expectDenied(call)));
    await expectError(student.marking.overview(), "FORBIDDEN");
    expect((await elsewhere.marking.list({ tab: "toMark" })).total).toBe(0);
  });
});

describe("words that the student may show", () => {
  it("need a yes for exactly these words", async () => {
    const { id: submissionId } = await createSubmission(room.enrollment, work);
    const { id: otherId } = room.mentor;
    const agreedBy = async () =>
      (
        await db.submission.findUniqueOrThrow({
          where: { id: submissionId },
          select: { feedbackSharedById: true },
        })
      ).feedbackSharedById;
    const mayShow = async () =>
      (await mentor.marking.queue({ assignmentId: work.id })).items[0]?.mayShow;
    const save = (words: string, answer?: boolean, api = mentor) =>
      api.marking.save({ submissionId, score: 8, words, mayShow: answer });

    await save("Clean code");
    expect(await mayShow()).toBe(false);
    await save("Clean code", true);
    expect(await mayShow()).toBe(true);
    expect(await agreedBy()).toBe(otherId);
    await save("Clean code", true, instructor);
    expect(await agreedBy()).toBe(otherId);

    await save("Clean code");
    expect(await mayShow()).toBe(true);
    await save("Please fix the search");
    expect(await mayShow()).toBe(false);

    await save("Good search", true, instructor);
    expect(await agreedBy()).toBe(room.instructor.id);
    await save("", true);
    expect(await agreedBy()).toBeNull();
  });
});
