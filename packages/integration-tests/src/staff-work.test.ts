import { beforeEach, describe, expect, it } from "vitest";

import { db } from "@tutly/db";

import type { Api } from "./harness/session";
import { addClass, createRoom, DAY } from "./harness/course";
import { expectDenied } from "./harness/expect";
import {
  createAssignment,
  createClassroom,
  createSubmission,
} from "./harness/factories";
import { as } from "./harness/session";

const daysAgo = (days: number) => new Date(Date.now() - days * DAY);

let room: Awaited<ReturnType<typeof createRoom>>;
let instructor: Api;
let mentor: Api;

beforeEach(async () => {
  room = await createRoom();
  instructor = await as(room.instructor);
  mentor = await as(room.mentor);
});

describe("the assignments of staff", () => {
  it("come with who handed in, their tests and their class", async () => {
    const early = await addClass(room.course, daysAgo(9), {
      title: "session-3",
    });
    const late = await addClass(room.course, daysAgo(2), {
      title: "session-4",
    });
    const cart = await createAssignment(early, { title: "Cart" });
    await db.attachment.update({
      where: { id: cart.id },
      data: {
        details: null,
        detailsJson: { type: "doc", content: [{ type: "paragraph" }] },
        testNames: { topics: [], tests: ["adds", "removes"] },
      },
    });
    const api = await createAssignment(late, { title: "Own API" });
    await db.attachment.update({
      where: { id: api.id },
      data: { details: "Build it" },
    });
    await createSubmission(room.enrollment, cart);
    await createSubmission(room.enrollment, cart);
    await createSubmission(room.classmateEnrollment, cart);

    const overview = await instructor.staffWork.overview();
    expect(overview).toMatchObject({
      courses: [
        {
          id: room.course.id,
          isOver: false,
          students: 2,
          assignments: 2,
          toMark: 3,
          withoutWork: 0,
        },
      ],
      work: [
        { title: "Own API", classNumber: 4, hasText: true, handedIn: 0 },
        {
          title: "Cart",
          classNumber: 3,
          hasText: false,
          tests: 2,
          handedIn: 2,
        },
      ],
    });
    expect(await instructor.menu.staff()).toMatchObject({ toMark: 3 });
  });

  it("show a mentor the own group", async () => {
    const cls = await addClass(room.course, daysAgo(2));
    const work = await createAssignment(cls);
    await createSubmission(room.classmateEnrollment, work);
    expect(await mentor.staffWork.overview()).toMatchObject({
      courses: [{ students: 1, assignments: 1, toMark: 0, withoutWork: 1 }],
      work: [{ id: work.id, handedIn: 0 }],
    });
  });

  it("of a course that is over are only counted until asked for", async () => {
    const work = await createAssignment(
      await addClass(room.course, daysAgo(90)),
    );
    await db.course.update({
      where: { id: room.course.id },
      data: { endDate: daysAgo(30) },
    });
    expect(await instructor.staffWork.overview()).toMatchObject({
      courses: [{ isOver: true, assignments: 1 }],
      work: [],
    });
    const input = { courseIds: [room.course.id] };
    expect(await instructor.staffWork.of(input)).toMatchObject([
      { id: work.id },
    ]);
  });

  it("are closed to students and to other colleges", async () => {
    const input = { courseIds: [room.course.id] };
    const student = await as(room.student);
    const elsewhere = await as((await createClassroom()).instructor);
    await expectDenied(student.staffWork.overview());
    await expectDenied(student.staffWork.of(input));
    await expectDenied(elsewhere.staffWork.of(input));
  });
});

describe("one assignment", () => {
  /** What the runner leaves behind, with the tests that pass. */
  async function handIn(
    who: "enrollment" | "classmateEnrollment",
    work: { id: string },
    passes: string[],
  ) {
    const { id: submissionId } = await createSubmission(room[who], work);
    const results = [
      { title: "/app.test.ts > Cart > adds", visibility: "VISIBLE" },
      { title: "/app.test.ts > Cart > removes", visibility: "VISIBLE" },
      { title: "/__hidden__/x.test.ts > keeps", visibility: "HIDDEN" },
    ].map((result) => {
      const passed = passes.some((name) => result.title.endsWith(name));
      const error = "\u001b[31mError: expected 1 to be 2\u001b[39m\n    at x";
      return { ...result, passed, ...(!passed && { error }) };
    });
    await db.submissionTestRun.create({
      data: {
        submissionId,
        assignmentId: work.id,
        status: passes.length === 3 ? "PASSED" : "FAILED",
        trigger: "auto-submit",
        visiblePassed: passes.length,
        visibleTotal: 3,
        outputSummary: { results },
      },
    });
    return submissionId;
  }

  it("has its numbers, and what fewest pass comes first", async () => {
    const cls = await addClass(room.course, daysAgo(9), { title: "session-3" });
    const work = await createAssignment(cls, { title: "Cart" });
    await db.attachment.update({
      where: { id: work.id },
      data: { testNames: { topics: [], tests: ["adds", "counts"] } },
    });
    await handIn("enrollment", work, ["adds"]);
    const last = await handIn("enrollment", work, ["adds", "keeps"]);
    await handIn("classmateEnrollment", work, ["adds", "removes", "keeps"]);
    await mentor.marking.save({ submissionId: last, score: 7, words: "" });

    const input = { assignmentId: work.id };
    expect(await instructor.staffWork.one(input)).toMatchObject({
      title: "Cart",
      course: { id: room.course.id },
      class: { id: cls.id, number: 3 },
      students: 2,
      handedIn: 2,
      average: 7,
      tested: 2,
      allPassed: 1,
      broken: 0,
      tests: [
        { name: "removes", isHidden: false, passed: 1, total: 2 },
        { name: "keeps", isHidden: true, passed: 2, total: 2 },
        { name: "adds", isHidden: false, passed: 2, total: 2 },
        { name: "counts", isHidden: false, passed: 0, total: 0 },
      ],
    });
    expect(await mentor.staffWork.one(input)).toMatchObject({
      students: 1,
      handedIn: 1,
      allPassed: 0,
    });

    const test = "/app.test.ts > Cart > removes";
    expect(await instructor.staffWork.failures({ ...input, test })).toEqual({
      total: 1,
      reasons: [{ text: "expected 1 to be 2", count: 1 }],
      people: [
        {
          person: expect.objectContaining({ id: room.student.id }),
          submissionId: last,
        },
      ],
    });
  });

  it("knows who has not handed in, and who has begun", async () => {
    const work = await createAssignment(
      await addClass(room.course, daysAgo(9)),
    );
    const input = { assignmentId: work.id };
    await db.playgroundDraft.create({
      data: {
        userId: room.student.id,
        key: `assignment:${work.id}`,
        files: {},
      },
    });
    const missing = await instructor.staffWork.missing(input);
    expect(missing.total).toBe(2);
    expect(
      missing.items.find(({ person }) => person.id === room.student.id),
    ).toMatchObject({ startedAt: expect.any(Date) });
    expect(
      missing.items.find(({ person }) => person.id === room.classmate.id),
    ).toMatchObject({ startedAt: null });
    expect((await mentor.staffWork.missing(input)).total).toBe(1);

    await createSubmission(room.enrollment, work);
    const { items } = await instructor.staffWork.missing(input);
    expect(items.map(({ person }) => person.id)).toEqual([room.classmate.id]);
  });

  it("is closed to students and to other colleges", async () => {
    const work = await createAssignment(
      await addClass(room.course, daysAgo(9)),
    );
    const input = { assignmentId: work.id };
    const student = await as(room.student);
    const elsewhere = await as((await createClassroom()).instructor);
    const calls = [student, elsewhere].flatMap(({ staffWork }) => [
      staffWork.one(input),
      staffWork.missing(input),
      staffWork.failures({ ...input, test: "x" }),
    ]);
    await Promise.all(calls.map((call) => expectDenied(call)));
  });
});
