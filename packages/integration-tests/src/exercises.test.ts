import { NextRequest } from "next/server";
import * as callbackRoute from "@/app/api/test-runner/callback/route";
import * as claimRoute from "@/app/api/test-runner/claim/route";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { CodeResult, CodeRun, RunOutcome } from "@tutly/utils/code-run";
import { bestOf, handInSaved } from "@tutly/api/lib/exercises/hand-in";
import { copyExercise } from "@tutly/api/lib/exercises/store";
import { db } from "@tutly/db";

import type { Classroom } from "./harness/factories";
import type { Api } from "./harness/session";
import { createClassroom } from "./harness/factories";
import { fakeService, SERVICE_SECRET, TEST_RUNNER } from "./harness/services";
import { anonymous, as } from "./harness/session";

let room: Classroom;
let instructor: Api;
let student: Api;

beforeEach(async () => {
  room = await createClassroom();
  [instructor, student] = await Promise.all([
    as(room.instructor),
    as(room.student),
  ]);
});

const SOLUTION = "print(sum(map(int, input().split())))  # the solution";
const SECRET_INPUT = "123454321 1";

type Save = Parameters<Api["exercises"]["save"]>[0];

const sumExercise = (changes: Partial<Save> = {}): Save => ({
  courseId: room.course.id,
  title: "Add the numbers",
  exercise: {
    kind: "PROGRAM",
    languages: ["python", "c"],
    solution: { language: "python", code: SOLUTION },
  },
  tests: [
    { input: "1 2\n", expected: "3\n", isHidden: false, points: 1 },
    {
      input: SECRET_INPUT,
      expected: "123454322",
      isHidden: true,
      points: 3,
      hint: "Think of large numbers.",
    },
  ],
  ...changes,
});

const save = async (changes: Partial<Save> = {}) =>
  (await instructor.exercises.save(sumExercise(changes))).id;

/** What the runner sends. */
const post = async (
  route: { POST: (request: NextRequest) => Promise<Response> },
  body: object,
) => {
  const response = await route.POST(
    new NextRequest("http://localhost:3000/api/test-runner", {
      method: "POST",
      headers: { "x-service-token": SERVICE_SECRET },
      body: JSON.stringify(body),
    }),
  );
  return {
    status: response.status,
    body: (await response.json()) as {
      claimed?: boolean;
      run?: { codeRun: CodeRun };
    },
  };
};

/** Plays the runner for one hand-in. */
async function check(testRunId: string, outcomes: RunOutcome[]) {
  const { body } = await post(claimRoute, { testRunId });
  const { codeRun } = body.run!;
  const codeResult: CodeResult = {
    status: "DONE",
    results: codeRun.tests.map(({ id }, index) => ({
      id,
      outcome: outcomes[index]!,
      timeMs: 12,
      stdout: `output ${index + 1}`,
    })),
  };
  await post(callbackRoute, { testRunId, codeResult });
  return codeRun;
}

const handIn = (id: string, code = "print(3)", api = student) =>
  api.exercises.handIn({ id, language: "python", code });

describe("writing an exercise", () => {
  it("gives the teacher everything back", async () => {
    const id = await save();
    const mine = await instructor.exercises.forEditing({ id });
    expect(mine).toMatchObject({
      title: "Add the numbers",
      maxAttempts: null,
      handedIn: 0,
      exercise: { solution: { code: SOLUTION }, compare: { by: "lines" } },
      tests: [
        { input: "1 2\n", isHidden: false, points: 1, hint: null },
        { input: SECRET_INPUT, isHidden: true, points: 3 },
      ],
    });

    // A test that stays keeps its id, whatever happens around it.
    const [first, second] = mine.tests;
    await instructor.exercises.save({
      ...sumExercise(),
      id,
      tests: [
        { ...second!, points: 5 },
        { ...first!, id: undefined },
      ],
    });
    const changed = await instructor.exercises.forEditing({ id });
    expect(changed.tests.map(({ id }) => id)[0]).toBe(second!.id);
    expect(changed.tests.map(({ points }) => points)).toEqual([5, 1]);
    expect(changed.tests[1]!.id).not.toBe(first!.id);
  });

  it("is only for whoever runs the course", async () => {
    const stranger = await as((await createClassroom()).instructor);
    const id = await save();
    for (const api of [student, await as(room.mentor), stranger]) {
      await expect(api.exercises.forEditing({ id })).rejects.toThrow();
      await expect(api.exercises.save(sumExercise())).rejects.toThrow();
      await expect(
        api.exercises.save({ ...sumExercise(), id }),
      ).rejects.toThrow();
    }
    await expect(
      (await anonymous()).exercises.open({ id }),
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });

  it("refuses what no student could solve", async () => {
    const exercise = sumExercise().exercise;
    await expect(
      save({ exercise: { ...exercise, languages: ["sql", "c"] } }),
    ).rejects.toThrow();
    await expect(
      save({ exercise: { ...exercise, kind: "FUNCTION" } }),
    ).rejects.toThrow();
  });

  it("cannot turn another assignment into an exercise", async () => {
    await expect(
      instructor.exercises.save({ ...sumExercise(), id: room.assignment.id }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("runs the solution without what it should print", async () => {
    const calls = fakeService(TEST_RUNNER, () => Response.json({ id: "r1" }));
    const { exercise, tests } = sumExercise();
    const run = { courseId: room.course.id, exercise, tests };
    const code = { language: "python" as const, code: SOLUTION };
    expect(
      await instructor.exercises.tryOut({ ...run, ...code, fillIn: true }),
    ).toEqual({ runId: "r1" });
    await instructor.exercises.tryOut({ ...run, ...code });

    const [filled, checked] = (await Promise.all(
      calls.map((call) => call.json()),
    )) as (CodeRun & { owner: string })[];
    expect(filled).toMatchObject({
      owner: room.instructor.id,
      files: { "main.py": SOLUTION },
      limits: { timeMs: 8000 },
      tests: [{ stdin: "1 2\n" }, { stdin: SECRET_INPUT }],
    });
    expect(JSON.stringify(filled)).not.toContain("expected");
    expect(JSON.stringify(filled)).not.toContain("isHidden");
    expect(checked!.tests[1]).toMatchObject({ expected: "123454322" });

    await expect(
      student.exercises.tryOut({ ...run, ...code }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

describe("before publishing, and again", () => {
  it("shows what a student will find, without storing anything", async () => {
    const { exercise, tests, title, courseId } = sumExercise();
    const before = await db.attachment.count();
    const seen = await instructor.exercises.preview({
      courseId,
      title,
      exercise,
      tests,
    });
    expect(seen).toMatchObject({
      title,
      hiddenTests: 1,
      examples: [{ input: "1 2\n" }],
      attempts: [],
    });
    expect(JSON.stringify(seen)).not.toContain(SECRET_INPUT);
    expect(await db.attachment.count()).toBe(before);
    await expect(
      student.exercises.preview({ courseId, title, exercise, tests }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("lists the teacher's own exercises, not those of others", async () => {
    await save({ title: "Add the numbers" });
    await save({ title: "Count words" });
    const own = await instructor.exercises.own({});
    expect(own.map(({ title }) => title)).toEqual([
      "Count words",
      "Add the numbers",
    ]);
    expect(own[0]).toMatchObject({ tests: 2, kind: "PROGRAM" });
    expect(JSON.stringify(own)).not.toContain("the solution");
    expect(await instructor.exercises.own({ search: "WORDS" })).toHaveLength(1);
    const stranger = await as((await createClassroom()).instructor);
    expect(await stranger.exercises.own({})).toEqual([]);
  });
});

describe("another batch", () => {
  it("gets a whole exercise, with solution and hidden tests", async () => {
    const id = await save({ classId: room.cls.id });
    const other = await instructor.courses.createCourse({
      title: "Batch-2",
      isPublished: true,
    });
    const courseId = other.id;
    const { copies } = await instructor.attachments.copyAssignments({
      fromCourseId: room.course.id,
      into: [{ courseId, assignments: [{ id, classId: null }] }],
      idempotencyKey: "copy-into-the-other-batch",
    });
    const [copy, original] = await Promise.all([
      instructor.exercises.forEditing({ id: copies[0]!.id }),
      instructor.exercises.forEditing({ id }),
    ]);
    expect(copy.courseId).toBe(courseId);
    expect(copy.exercise).toEqual(original.exercise);
    expect(copy.tests.map(({ input, isHidden }) => [input, isHidden])).toEqual(
      original.tests.map(({ input, isHidden }) => [input, isHidden]),
    );
  });
});

describe("solving an exercise", () => {
  it("shows the examples, and nothing of the solution or hidden tests", async () => {
    const id = await save();
    const seen = await student.exercises.open({ id });
    expect(seen).toMatchObject({
      languages: ["python", "c"],
      canHandIn: true,
      canEdit: false,
      hiddenTests: 1,
      points: 4,
      examples: [{ number: 1, input: "1 2\n", expected: "3\n" }],
      saved: null,
      attempts: [],
    });
    expect(seen.starters.c).toContain("int main");

    const everything = JSON.stringify([
      seen,
      await student.assignments.getAssignmentDetailData({ assignmentId: id }),
      await student.assignments.listAssignments({}),
      await student.agent.assignments.get({ assignmentId: id }),
    ]);
    expect(everything).not.toContain("the solution");
    expect(everything).not.toContain(SECRET_INPUT);
    expect(everything).not.toContain("large numbers");
  });

  it("is closed for people outside the course", async () => {
    const id = await save();
    const other = await as((await createClassroom()).student);
    await expect(other.exercises.open({ id })).rejects.toThrow();
    await expect(handIn(id, "x", other)).rejects.toThrow();
    await expect(
      other.exercises.run({ id, language: "python", code: "x" }),
    ).rejects.toThrow();
  });

  it("runs only the examples, or the student's own input", async () => {
    const id = await save();
    const calls = fakeService(TEST_RUNNER, () => Response.json({ id: "r2" }));
    await student.exercises.run({ id, language: "python", code: "x" });
    await student.exercises.run({
      id,
      language: "python",
      code: "x",
      input: "5 5",
    });
    const [examples, own] = (await Promise.all(
      calls.map((call) => call.json()),
    )) as CodeRun[];
    expect(examples!.tests).toHaveLength(1);
    expect(JSON.stringify(examples)).not.toContain(SECRET_INPUT);
    expect(own!.tests).toEqual([{ id: "own", stdin: "5 5" }]);

    await expect(
      student.exercises.run({ id, language: "java", code: "x" }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("says so when the runner is away", async () => {
    const id = await save();
    fakeService(TEST_RUNNER, () => {
      throw new Error("connection refused");
    });
    await expect(
      student.exercises.run({ id, language: "python", code: "x" }),
    ).rejects.toMatchObject({ code: "SERVICE_UNAVAILABLE" });
  });

  it("asks the runner for the state in the student's own name", async () => {
    const calls = fakeService(TEST_RUNNER, () =>
      Response.json({ state: "WAITING", ahead: 3 }),
    );
    expect(await student.exercises.runState({ runId: "a/b" })).toEqual({
      state: "WAITING",
      ahead: 3,
    });
    expect(calls[0]!.url).toContain("/runs/a%2Fb?");
    expect(new URL(calls[0]!.url).searchParams.get("owner")).toBe(
      room.student.id,
    );
  });

  it("keeps the code of every language, and notices another tab", async () => {
    const id = await save();
    const codes = { python: "print()", c: "int main;" };
    const first = await student.exercises.saveCode({
      id,
      language: "c",
      codes,
      basedOn: null,
    });
    expect(first.status).toBe("SAVED");
    expect((await student.exercises.open({ id })).saved).toMatchObject({
      language: "c",
      codes,
      version: first.version,
    });
    expect(
      await student.exercises.saveCode({
        id,
        language: "python",
        codes: { python: "old tab" },
        basedOn: null,
      }),
    ).toMatchObject({ status: "OUTDATED" });
  });
});

describe("handing in", () => {
  it("tells the runner, which gets every test", async () => {
    const calls = fakeService(TEST_RUNNER);
    const id = await save();
    const attempt = await handIn(id);
    expect(attempt).toMatchObject({ number: 1, state: "WAITING" });
    await vi.waitFor(() => expect(calls).toHaveLength(1));
    expect(await calls[0]!.json()).toEqual({ testRunId: attempt.id });

    const run = await check(attempt.id, ["PASSED", "PASSED"]);
    expect(run).toMatchObject({
      language: "python",
      files: { "main.py": "print(3)" },
      compare: { by: "lines" },
      tests: [
        { stdin: "1 2\n", expected: "3\n" },
        { stdin: SECRET_INPUT, expected: "123454322", isHidden: true },
      ],
    });
  });

  it("shows a hidden test only with what kind of failure and the hint", async () => {
    const id = await save();
    const { id: attemptId } = await handIn(id);
    await check(attemptId, ["PASSED", "TOO_SLOW"]);
    const seen = await student.exercises.attempt({ attemptId });
    expect(seen).toMatchObject({
      state: "DONE",
      code: "print(3)",
      result: { passed: 1, total: 2, score: 1, maxScore: 4 },
      tests: [
        { outcome: "PASSED", details: { stdout: "output 1" }, hint: null },
        {
          isHidden: true,
          outcome: "TOO_SLOW",
          details: null,
          hint: "Think of large numbers.",
        },
      ],
    });
    // Even though the fake runner sent it.
    expect(JSON.stringify(seen)).not.toContain("output 2");
    const stored = await db.submissionTestRun.findUniqueOrThrow({
      where: { id: attemptId },
    });
    expect(JSON.stringify(stored)).not.toContain("output 2");
  });

  it("counts the best of all hand-ins, once", async () => {
    const id = await save();
    const first = await handIn(id, "good");
    await check(first.id, ["PASSED", "PASSED"]);
    const second = await handIn(id, "worse");
    await check(second.id, ["PASSED", "WRONG_OUTPUT"]);

    const submissions = await db.submission.findMany({
      where: { attachmentId: id },
      include: { points: true, review: true, testRuns: true },
    });
    expect(submissions).toMatchObject([
      {
        status: "SUBMITTED",
        data: { language: "python", code: "good" },
        points: [{ category: "TESTS", score: 4, maxScore: 4 }],
        review: { status: "AUTO_SCORED", autoScore: 4 },
      },
    ]);
    expect(submissions[0]!.testRuns).toHaveLength(2);
    expect(await bestOf(db, submissions[0]!.id)).toEqual({
      score: 4,
      maxScore: 4,
      waiting: false,
    });
    const { attempts } = await student.exercises.open({ id });
    expect(
      attempts.map(({ number, result }) => [number, result?.score]),
    ).toEqual([
      [2, 1],
      [1, 4],
    ]);
  });

  it("waits for the last answer, and stops at the limit", async () => {
    const id = await save({ maxAttempts: 1 });
    const key = "a-key-of-at-least-16-letters";
    const input = { id, language: "python" as const, code: "print(3)" };
    const first = await student.exercises.handIn({
      ...input,
      idempotencyKey: key,
    });
    const again = await student.exercises.handIn({
      ...input,
      idempotencyKey: key,
    });
    expect(again.id).toBe(first.id);
    await expect(handIn(id)).rejects.toThrow("still being checked");
    await check(first.id, ["CRASHED", "CRASHED"]);
    await expect(handIn(id)).rejects.toThrow("all your hand-ins");
  });

  it("keeps the hand-in when the runner breaks, without a mark", async () => {
    const id = await save();
    const attempt = await handIn(id);
    await post(callbackRoute, {
      testRunId: attempt.id,
      codeResult: { status: "RUNNER_ERROR", results: [] },
    });
    expect(
      await student.exercises.attempt({ attemptId: attempt.id }),
    ).toMatchObject({ state: "NOT_RUN", code: "print(3)", tests: null });
    expect(
      await db.point.count({ where: { submissions: { attachmentId: id } } }),
    ).toBe(0);
    // And they can try again.
    expect(await handIn(id)).toMatchObject({ number: 2 });
  });

  it("gives the notes of the compiler with a hand-in that does not compile", async () => {
    const id = await save();
    const { id: attemptId } = await handIn(id, "prin(");
    const note = { file: "main.py", line: 1, message: "bad", isError: true };
    await post(claimRoute, { testRunId: attemptId });
    await post(callbackRoute, {
      testRunId: attemptId,
      codeResult: {
        status: "DID_NOT_COMPILE",
        compile: { output: "bad", notes: [note] },
        results: [],
      },
    });
    expect(await student.exercises.attempt({ attemptId })).toMatchObject({
      compile: { notes: [note] },
      result: { passed: 0, total: 2, score: 0 },
      tests: [{ outcome: "NOT_RUN" }, { outcome: "NOT_RUN" }],
    });
  });

  it("is seen by the student and their teachers, nobody else", async () => {
    const id = await save();
    const { id: attemptId } = await handIn(id);
    const see = async (user: { id: string }) =>
      (await as(user)).exercises.attempt({ attemptId });
    expect(await see(room.mentor)).toMatchObject({ code: "print(3)" });
    expect(await see(room.instructor)).toMatchObject({ code: "print(3)" });
    await expect(see(room.classmate)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });
});

describe("the exercises of a class", () => {
  it("shows them in order, with the solved ones", async () => {
    const classId = room.cls.id;
    const first = await save({ title: "First", classId });
    const second = await save({ title: "Second", classId });
    await save({ title: "Elsewhere" });
    const { id: attemptId } = await handIn(first);
    await check(attemptId, ["PASSED", "PASSED"]);

    expect(await student.exercises.around({ id: second })).toMatchObject({
      courseId: room.course.id,
      class: { id: classId },
      exercises: [
        { id: first, title: "First", isSolved: true },
        { id: second, title: "Second", isSolved: false },
      ],
    });
    const { exercises } = await (
      await as(room.classmate)
    ).exercises.around({ id: second });
    expect(exercises.map(({ isSolved }) => isSolved)).toEqual([false, false]);
    await expect(
      (await as(room.outsider)).exercises.around({ id: second }),
    ).rejects.toThrow();
  });
});

describe("a function to write", () => {
  const twoSum = () =>
    save({
      exercise: {
        kind: "FUNCTION",
        languages: ["python", "java"],
        signature: {
          name: "twoSum",
          params: [
            { name: "nums", type: "int[]" },
            { name: "target", type: "int" },
          ],
          returns: "int[]",
        },
      },
      tests: [
        {
          input: "[2, 7]\n9",
          expected: "[0,1]",
          isHidden: false,
          points: 1,
        },
      ],
    });

  it("starts with an empty function and runs inside our main file", async () => {
    const id = await twoSum();
    const { starters } = await student.exercises.open({ id });
    expect(starters.python).toContain(
      "def twoSum(nums: list[int], target: int)",
    );
    expect(starters.java).toContain("int[] twoSum(int[] nums, int target)");

    const calls = fakeService(TEST_RUNNER, () => Response.json({ id: "r3" }));
    await student.exercises.run({ id, language: "python", code: "mine" });
    const run = (await calls[0]!.json()) as CodeRun;
    expect(Object.keys(run.files).sort()).toEqual(["main.py", "solution.py"]);
    expect(run.files["solution.py"]).toBe("mine");
    expect(run.tests[0]).toMatchObject({ stdin: "2 2 7\n9\n" });

    await expect(
      student.exercises.run({
        id,
        language: "python",
        code: "mine",
        input: "[2, 7]\nnine",
      }),
    ).rejects.toThrow("target: This has to be a whole number.");
  });
});

describe("for tests with a time", () => {
  const who = () => ({
    userId: room.student.id,
    enrolledUserId: room.enrollment.id,
  });

  it("copies an exercise with everything but the work", async () => {
    const id = await save();
    await handIn(id);
    const copy = await db.$transaction((tx) =>
      copyExercise(tx, id, { courseId: room.course.id }),
    );
    const {
      id: _,
      handedIn,
      tests,
      ...rest
    } = await instructor.exercises.forEditing({ id: copy.id });
    const original = await instructor.exercises.forEditing({ id });
    expect(handedIn).toBe(0);
    expect(original).toMatchObject(rest);
    expect(tests.map(({ id, ...test }) => test)).toEqual(
      original.tests.map(({ id, ...test }) => test),
    );
    expect(tests[0]!.id).not.toBe(original.tests[0]!.id);
  });

  it("hands in what was saved when the time is over, once", async () => {
    const id = await save({ maxAttempts: 1 });
    const finish = () =>
      db.$transaction((tx) => handInSaved(tx, { exerciseId: id, ...who() }));
    expect(await finish()).toBeNull();

    await handIn(id, "first");
    await student.exercises.saveCode({
      id,
      language: "python",
      codes: { python: "last words" },
      basedOn: null,
    });
    const done = await finish();
    expect(done).not.toBeNull();
    expect(await bestOf(db, done!.submissionId)).toMatchObject({
      waiting: true,
    });
    expect(
      await student.exercises.attempt({ attemptId: done!.runId }),
    ).toMatchObject({ number: 2, code: "last words" });
    expect(await finish()).toBeNull();
  });
});
