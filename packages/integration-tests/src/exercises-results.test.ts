import { beforeEach, describe, expect, it, vi } from "vitest";

import type { RunOutcome } from "@tutly/utils/code-run";
import { runSomeAgain } from "@tutly/api/lib/exercises/recheck";
import { writeToMissing } from "@tutly/api/lib/exercises/write-to-missing";
import { db } from "@tutly/db";

import type { Classroom } from "./harness/factories";
import type { Api } from "./harness/session";
import { check, post } from "./harness/exercises";
import {
  createClassroom,
  createCourse,
  createUser,
  enroll,
} from "./harness/factories";
import { as } from "./harness/session";

let room: Classroom;
let instructor: Api;
let mentor: Api;
let student: Api;
let classmate: Api;

beforeEach(async () => {
  room = await createClassroom();
  [instructor, mentor, student, classmate] = (await Promise.all(
    [room.instructor, room.mentor, room.student, room.classmate].map(as),
  )) as [Api, Api, Api, Api];
});

type Save = Parameters<Api["exercises"]["save"]>[0];

const tests: Save["tests"] = [
  { input: "1 2", expected: "3", isHidden: false, points: 1 },
  { input: "0 0", expected: "0", isHidden: true, points: 3, hint: "Zero?" },
  { input: "5 5", expected: "10", isHidden: true, points: 6 },
];

const write = (changes: Partial<Save> = {}): Save => ({
  courseId: room.course.id,
  classId: room.cls.id,
  title: "Add the numbers",
  exercise: { kind: "PROGRAM", languages: ["python"] },
  tests,
  ...changes,
});

const save = async (changes: Partial<Save> = {}) =>
  (await instructor.exercises.save(write(changes))).id;

async function handIn(
  api: Api,
  id: string,
  outcomes: RunOutcome[],
  code = "print(3)",
) {
  const { id: attemptId } = await api.exercises.handIn({
    id,
    language: "python",
    code,
  });
  await check(attemptId, outcomes);
  return attemptId;
}

const pointsOf = async (id: string) =>
  (
    await db.point.findMany({
      where: { submissions: { attachmentId: id }, category: "TESTS" },
      select: { score: true, maxScore: true, testRunId: true },
    })
  )[0];

/** The same steps, with names of their own. */
const solve = (total: string, value: string) => `
def largest_gap(values):
    ${total} = 0
    for index in range(1, len(values)):
        ${value} = abs(values[index] - values[index - 1])
        if ${value} > ${total} and ${value} % 2 == 0:
            ${total} = ${value}
    return ${total}

count = int(input())
rows = [int(part) for part in input().split()]
print(largest_gap(rows[:count]))
`;

const PASSED: RunOutcome[] = ["PASSED", "PASSED", "PASSED"];

describe("how it went", () => {
  it("shows everybody with their best hand-in, and what most fail at", async () => {
    const id = await save();
    await handIn(student, id, ["PASSED", "CRASHED", "WRONG_OUTPUT"]);
    await handIn(student, id, ["PASSED", "CRASHED", "PASSED"]);
    await handIn(student, id, ["WRONG_OUTPUT", "CRASHED", "CRASHED"]);
    const seen = await instructor.exercises.howItWent({ id });
    expect(seen).toMatchObject({
      title: "Add the numbers",
      course: { id: room.course.id },
      tests: 3,
      points: 10,
      canEdit: true,
      doNotStart: 0,
      outdated: { count: 0, isRunning: false },
      failing: [{ number: 2, students: 1, outcome: "CRASHED", input: "0 0" }],
    });
    const rows = new Map(seen.students.map((row) => [row.username, row]));
    expect(rows.size).toBe(2);
    expect(rows.get(room.student.username)).toMatchObject({
      handIns: 3,
      passed: 2,
      total: 3,
      score: 7,
      isWaiting: false,
    });
    expect(rows.get(room.classmate.username)).toMatchObject({
      handIns: 0,
      runId: null,
      savedAt: null,
    });
  });

  it("tells who has begun, and whose code does not start", async () => {
    const id = await save();
    await classmate.exercises.saveCode({
      id,
      language: "python",
      codes: { python: "print(" },
      basedOn: null,
    });
    const attempt = await student.exercises.handIn({
      id,
      language: "python",
      code: "prin(",
    });
    await post("claim", { testRunId: attempt.id });
    await post("callback", {
      testRunId: attempt.id,
      codeResult: {
        status: "DID_NOT_COMPILE",
        compile: { output: "bad", notes: [] },
        results: [],
      },
    });
    const seen = await instructor.exercises.howItWent({ id });
    expect(seen).toMatchObject({ doNotStart: 1, failing: [] });
    const begun = seen.students.find(
      ({ username }) => username === room.classmate.username,
    );
    expect(begun?.savedAt).toBeInstanceOf(Date);
  });

  it("is for teachers, and a mentor sees the own group", async () => {
    const id = await save();
    await handIn(classmate, id, ["PASSED", "PASSED", "PASSED"]);
    const own = await mentor.exercises.howItWent({ id });
    expect(own.canEdit).toBe(false);
    expect(own.students.map(({ username }) => username)).toEqual([
      room.student.username,
    ]);
    const outsider = await as(room.outsider);
    for (const api of [student, outsider]) {
      await expect(api.exercises.howItWent({ id })).rejects.toThrow();
      await expect(api.exercises.similar({ id })).rejects.toThrow();
      await expect(
        api.exercises.handInsOf({ id, username: room.classmate.username }),
      ).rejects.toThrow();
      await expect(
        api.exercises.writeToMissing({
          id,
          text: "Hello",
          idempotencyKey: "a-key-of-at-least-16-letters",
        }),
      ).rejects.toThrow();
    }
    await expect(
      mentor.exercises.handInsOf({ id, username: room.classmate.username }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(mentor.exercises.runAgain({ id })).rejects.toThrow();
  });

  it("shows all hand-ins of a student, with the input of hidden tests", async () => {
    const id = await save();
    await handIn(student, id, ["PASSED", "PASSED", "CRASHED"], "first");
    const second = await handIn(
      student,
      id,
      ["PASSED", "PASSED", "PASSED"],
      "second",
    );
    const { username } = room.student;
    const seen = await mentor.exercises.handInsOf({ id, username });
    expect(seen).toMatchObject({
      person: { username },
      countedId: second,
      attempts: [
        { number: 2, result: { passed: 3 } },
        { number: 1, result: { passed: 2 } },
      ],
      exercise: {
        examples: [
          { number: 1, input: "1 2", isHidden: false },
          { number: 2, input: "0 0", isHidden: true },
          { number: 3, input: "5 5", isHidden: true },
        ],
      },
    });
    // The student still does not get them.
    const own = JSON.stringify(await student.exercises.open({ id }));
    expect(own).not.toContain("5 5");
  });

  it("finds two that are nearly the same", async () => {
    const id = await save();
    await handIn(student, id, PASSED, solve("best", "gap"));
    await handIn(classmate, id, PASSED, solve("most", "step"));
    expect(await instructor.exercises.similar({ id })).toMatchObject([
      {
        language: "python",
        students: [
          { username: expect.any(String) as string },
          { username: expect.any(String) as string },
        ],
      },
    ]);
    expect(await mentor.exercises.similar({ id })).toEqual([]);
  });
});

describe("the same exercise in an older batch", () => {
  /** Another batch with one student, who hands in this code. */
  const olderBatch = async (id: string, code: string) => {
    const course = await createCourse(room.instructor, { title: "Batch 2025" });
    const senior = await createUser(room.organization);
    await enroll(senior, course);
    const { copies } = await instructor.attachments.copyAssignments({
      fromCourseId: room.course.id,
      into: [{ courseId: course.id, assignments: [{ id, classId: null }] }],
      idempotencyKey: `copy-into-the-older-batch-${course.id}`,
    });
    const copyId = copies[0]!.id;
    await handIn(await as(senior), copyId, PASSED, code);
    return { copyId, senior, course };
  };

  it("is compared as well, and says which batch it was", async () => {
    const id = await save();
    const { copyId, senior, course } = await olderBatch(
      id,
      solve("best", "gap"),
    );
    await handIn(student, id, PASSED, solve("most", "step"));
    const [group, ...others] = await instructor.exercises.similar({ id });
    expect(others).toEqual([]);
    expect(
      group!.students
        .map(({ username, batch, exerciseId }) => [username, batch, exerciseId])
        .sort(),
    ).toEqual(
      [
        [room.student.username, null, id],
        [senior.username, course.title, copyId],
      ].sort(),
    );
    // It works from the copy as well, and a mentor only sees the own group.
    expect(await instructor.exercises.similar({ id: copyId })).toHaveLength(1);
    expect(await mentor.exercises.similar({ id })).toEqual([]);
  });

  it("only shows where somebody of this batch is in the group", async () => {
    const id = await save();
    await olderBatch(id, solve("best", "gap"));
    await olderBatch(id, solve("top", "jump"));
    await handIn(student, id, PASSED, "print(3)");
    expect(await instructor.exercises.similar({ id })).toEqual([]);
  });

  it("is known when a new one began with it", async () => {
    const id = await save();
    const { copyId } = await olderBatch(id, solve("best", "gap"));
    const again = await save({ copyOf: copyId });
    await handIn(student, again, PASSED, solve("most", "step"));
    expect(await instructor.exercises.similar({ id: again })).toHaveLength(1);
    const stranger = await as((await createClassroom()).instructor);
    await expect(
      stranger.exercises.save(write({ copyOf: id })),
    ).rejects.toThrow();
  });
});

describe("after the tests have changed", () => {
  const changed = async (id: string, list: Save["tests"]) => {
    const { tests: before } = await instructor.exercises.forEditing({ id });
    await instructor.exercises.save(
      write({
        id,
        tests: list.map((test, index) => ({ ...test, id: before[index]?.id })),
      }),
    );
  };
  const outdated = async (id: string) =>
    (await instructor.exercises.howItWent({ id })).outdated;
  const startedAt = async (id: string) => {
    const [row] = await db.$queryRaw<{ at: string }[]>`
      select exercise->>'runAgainAt' as at from "AssignmentConfig"
      where "assignmentId" = ${id}`;
    return new Date(row!.at);
  };

  it("keeps all points until the hand-ins run again", async () => {
    const id = await save();
    const good = await handIn(student, id, ["PASSED", "PASSED", "PASSED"], "a");
    const other = await handIn(
      student,
      id,
      ["PASSED", "PASSED", "CRASHED"],
      "b",
    );
    // A hint or a title changes no result.
    await changed(id, [tests[0]!, { ...tests[1]!, hint: "Look" }, tests[2]!]);
    expect(await outdated(id)).toMatchObject({ count: 0, isRunning: false });

    await changed(id, [
      tests[0]!,
      tests[1]!,
      { ...tests[2]!, expected: "11", points: 5 },
    ]);
    expect(await outdated(id)).toMatchObject({
      count: 2,
      neverRan: 0,
      isRunning: false,
    });
    expect(await pointsOf(id)).toMatchObject({ score: 10, maxScore: 10 });

    expect(await instructor.exercises.runAgain({ id })).toEqual({ count: 2 });
    await vi.waitFor(async () =>
      expect(
        await db.submissionTestRun.count({
          where: { assignmentId: id, status: "QUEUED" },
        }),
      ).toBe(2),
    );
    expect(await outdated(id)).toMatchObject({ isRunning: true });

    // The one that counted fails now. Nobody loses points before the last one.
    await check(good, ["PASSED", "PASSED", "WRONG_OUTPUT"]);
    expect(await pointsOf(id)).toMatchObject({ score: 10, testRunId: good });
    await check(other, ["PASSED", "PASSED", "PASSED"]);
    expect(await pointsOf(id)).toMatchObject({
      score: 9,
      maxScore: 9,
      testRunId: other,
    });
    expect(
      await db.submission.findFirst({ where: { attachmentId: id } }),
    ).toMatchObject({ data: { code: "b" } });

    expect(await runSomeAgain(db, id, await startedAt(id))).toEqual({
      isDone: true,
    });
    expect(await outdated(id)).toMatchObject({ count: 0, isRunning: false });
    // Saving once more does not bring it back.
    const { tests: now } = await instructor.exercises.forEditing({ id });
    await instructor.exercises.save(write({ id, tests: now }));
    expect(await outdated(id)).toMatchObject({ count: 0, isRunning: false });
  });

  it("lets points go down when no hand-in passes any more", async () => {
    const id = await save();
    const only = await handIn(student, id, ["PASSED", "PASSED", "PASSED"]);
    await changed(id, [tests[0]!, tests[1]!, { ...tests[2]!, expected: "x" }]);
    await instructor.exercises.runAgain({ id });
    await vi.waitFor(async () =>
      expect(
        await student.exercises.attempt({ attemptId: only }),
      ).toMatchObject({ state: "WAITING" }),
    );
    await check(only, ["PASSED", "WRONG_OUTPUT", "WRONG_OUTPUT"]);
    expect(await pointsOf(id)).toMatchObject({ score: 1 });
  });

  it("checks a hand-in that never ran", async () => {
    const id = await save();
    const attempt = await student.exercises.handIn({
      id,
      language: "python",
      code: "print(3)",
    });
    await post("callback", {
      testRunId: attempt.id,
      codeResult: { status: "RUNNER_ERROR", results: [] },
    });
    expect(await outdated(id)).toMatchObject({
      count: 1,
      neverRan: 1,
      isRunning: false,
    });
    await instructor.exercises.runAgain({ id });
    await vi.waitFor(() => check(attempt.id, ["PASSED", "PASSED", "PASSED"]));
    expect(await pointsOf(id)).toMatchObject({ score: 10 });
    expect(await outdated(id)).toMatchObject({ count: 0 });
  });
});

describe("writing to whoever is missing", () => {
  it("sends one message each, once, and none to who has handed in", async () => {
    const id = await save();
    await handIn(student, id, ["PASSED", "PASSED", "PASSED"]);
    const input = {
      exerciseId: id,
      courseId: room.course.id,
      senderId: room.instructor.id,
      text: "Still open until Friday.",
      key: "a-key-of-at-least-16-letters",
    };
    expect(await writeToMissing(db, input)).toEqual({ written: 1 });
    await writeToMissing(db, input);
    const sent = await db.message.findMany({
      where: { senderId: room.instructor.id },
      include: { group: { include: { members: true } } },
    });
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      content: "Still open until Friday.",
      group: { type: "DIRECT" },
    });
    expect(sent[0]!.group.members.map(({ userId }) => userId).sort()).toEqual(
      [room.instructor.id, room.classmate.id].sort(),
    );
    // The same chat the app opens.
    expect(
      await instructor.chat.createOrGetDM({ targetUserId: room.classmate.id }),
    ).toEqual({ groupId: sent[0]!.groupId });
  });
});
