import { beforeAll, describe, expect, it } from "vitest";

import type { RunOutcome } from "@tutly/utils/code-run";
import { recordHandIn } from "@tutly/api/lib/exercises/hand-in";
import { closeAndMark } from "@tutly/api/lib/papers/mark";
import { db } from "@tutly/db";

import type { Classroom } from "./harness/factories";
import type { Api } from "./harness/session";
import { expectDenied, expectError } from "./harness/expect";
import { createClassroom } from "./harness/factories";
import {
  createPaper,
  fromNow,
  letTimeRunOut,
  paperOf,
  seat,
  stored,
} from "./harness/papers";
import { as } from "./harness/session";

const SOLUTION = "print(sum(map(int, input().split())))  # the solution";
const HIDDEN = "987654321 1";

describe("a coding exercise in a test", () => {
  let room: Classroom;
  let teacher: Api;
  let mentor: Api;
  let student: Api;
  let classmate: Api;
  let original: string;

  beforeAll(async () => {
    room = await createClassroom();
    [teacher, mentor, student, classmate] = await Promise.all([
      as(room.instructor),
      as(room.mentor),
      as(room.student),
      as(room.classmate),
    ]);
    const exercise = await teacher.exercises.save({
      courseId: room.course.id,
      title: "Add the numbers",
      exercise: {
        kind: "PROGRAM",
        languages: ["python"],
        solution: { language: "python", code: SOLUTION },
      },
      tests: [
        { input: "1 2\n", expected: "3\n", isHidden: false, points: 1 },
        { input: HIDDEN, expected: "987654322", isHidden: true, points: 3 },
      ],
    });
    original = exercise.id;
  });

  /** One question for half a mark and one exercise for five marks. */
  const newTest = async (opensAt = fromNow(-5)) => {
    const input = {
      courseId: room.course.id,
      title: "Lab test",
      opensAt: null as Date | null,
      closesAt: fromNow(60),
      minutes: 30,
      paper: await createPaper(room, { kinds: ["one"] }),
    };
    const { id: testId } = await teacher.papers.saveTest(input);
    const { id: exerciseId } = await teacher.papers.addExercise({
      testId,
      exerciseId: original,
    });
    input.paper.parts.push({
      id: "code",
      title: "Part B",
      items: [{ id: "code-1", exercise: exerciseId, points: 500 }],
    });
    await teacher.papers.saveTest({ ...input, testId, opensAt });
    return { testId, exerciseId, input };
  };

  const enter = async (testId: string, who = student) =>
    paperOf(await who.papers.enter({ testId, seat: seat("a") }));

  const saveCode = (id: string, code: string, who = student) =>
    who.exercises.saveCode({
      id,
      language: "python",
      codes: { python: code },
      basedOn: null,
    });

  const runOf = (exerciseId: string) =>
    db.submissionTestRun.findFirstOrThrow({
      where: { assignmentId: exerciseId },
      orderBy: { createdAt: "desc" },
      select: { id: true, status: true },
    });

  /** Plays the runner. */
  const check = async (exerciseId: string, outcomes: RunOutcome[]) => {
    const [run, tests] = await Promise.all([
      runOf(exerciseId),
      db.assignmentTestCase.findMany({
        where: { assignmentId: exerciseId },
        orderBy: { visibility: "asc" },
        select: { id: true },
      }),
    ]);
    await recordHandIn(db, run.id, {
      status: "DONE",
      results: tests.map(({ id }, index) => ({
        id,
        outcome: outcomes[index]!,
      })),
    });
  };

  it("stays closed until the student has started this test", async () => {
    const { testId, exerciseId } = await newTest(fromNow(5));
    const calls = (api: Api) => [
      api.exercises.open({ id: exerciseId }),
      api.exercises.around({ id: exerciseId }),
      saveCode(exerciseId, "print(1)", api),
      api.exercises.run({ id: exerciseId, language: "python", code: "x" }),
      api.exercises.handIn({ id: exerciseId, language: "python", code: "x" }),
    ];
    for (const api of [student, classmate, mentor])
      await Promise.all(calls(api).map(expectDenied));

    await db.attachment.update({
      where: { id: testId },
      data: { opensAt: fromNow(-1) },
    });
    // Open, but not started by the classmate.
    await enter(testId);
    await Promise.all(calls(classmate).map(expectDenied));
    const seen = await student.exercises.open({ id: exerciseId });
    expect(seen).toMatchObject({ results: "visible", canHandIn: false });
    expect(seen.endsAt).toBeInstanceOf(Date);
    expect(JSON.stringify(seen)).not.toContain("the solution");
    expect(JSON.stringify(seen)).not.toContain(HIDDEN);
    // The original is still the ordinary exercise of the course.
    expect(await classmate.exercises.open({ id: original })).toMatchObject({
      endsAt: null,
      results: "all",
    });
  });

  it("keeps the rows of a query back when results come later", async () => {
    const { testId, exerciseId, input } = await newTest();
    const { id: query } = await teacher.exercises.save({
      courseId: room.course.id,
      title: "All names",
      exercise: { kind: "SQL", languages: ["sql"] },
      tests: [
        {
          input: "CREATE TABLE people (name TEXT);",
          expected: { columns: ["name"], rows: [["Asha"]] },
          isHidden: false,
          points: 1,
        },
      ],
    });
    const { id: queryId } = await teacher.papers.addExercise({
      testId,
      exerciseId: query,
    });
    input.paper.exerciseResults = "none";
    input.paper.parts[0]!.items.push({
      id: "query",
      exercise: queryId,
      points: 100,
    });
    await teacher.papers.saveTest({ ...input, testId, opensAt: fromNow(-5) });
    await enter(testId);

    const { examples } = await student.exercises.open({ id: queryId });
    expect(examples[0]).toMatchObject({
      input: "CREATE TABLE people (name TEXT);",
    });
    expect(examples[0]!.expected).toBeUndefined();
    // The answer of this one stands in the text.
    const sum = await student.exercises.open({ id: exerciseId });
    expect(sum.examples[0]!.expected).toBe("3\n");
  });

  it("counts what stands in the editor at the end", async () => {
    const { testId, exerciseId } = await newTest();
    const { questions, sittingId } = await enter(testId);
    expect(questions[1]).toMatchObject({
      kind: "EXERCISE",
      text: "Add the numbers",
      exerciseId,
      points: 500,
    });
    await saveCode(exerciseId, "print(3)");
    // There is one "Hand in", and it belongs to the test.
    await expectDenied(
      student.exercises.handIn({
        id: exerciseId,
        language: "python",
        code: "print(3)",
      }),
    );
    await student.papers.handIn({
      sittingId,
      tab: seat("a").tab,
      changes: {},
    });
    expect((await stored(sittingId)).sitting.marks).toMatchObject({
      points: [0, null],
      total: null,
      max: 550,
      isWaiting: true,
    });
    await check(exerciseId, ["PASSED", "WRONG_OUTPUT"]);
    await closeAndMark(db, { testId });
    const { marks } = (await stored(sittingId)).sitting;
    expect(marks).toMatchObject({ points: [0, 125], total: 125 });
    expect(marks?.isWaiting).toBeUndefined();
  });

  it("hands in the saved code when the time is over, once", async () => {
    const { testId, exerciseId } = await newTest();
    const { sittingId } = await enter(testId);
    await saveCode(exerciseId, SOLUTION);
    await letTimeRunOut(sittingId);
    await expectDenied(student.exercises.open({ id: exerciseId }));
    await expectDenied(saveCode(exerciseId, "too late"));
    await expectDenied(
      student.exercises.handIn({
        id: exerciseId,
        language: "python",
        code: "too late",
      }),
    );

    await closeAndMark(db, { testId });
    await closeAndMark(db, { testId });
    expect(
      await db.submissionTestRun.count({ where: { assignmentId: exerciseId } }),
    ).toBe(1);
    await check(exerciseId, ["PASSED", "PASSED"]);
    await closeAndMark(db, { testId });
    expect((await stored(sittingId)).sitting.marks?.total).toBe(500);
  });

  it("leaves it to a person when the code could not be run", async () => {
    const { testId, exerciseId } = await newTest();
    const { sittingId } = await enter(testId);
    await saveCode(exerciseId, SOLUTION);
    await teacher.papers.end({ testId, username: room.student.username });
    await recordHandIn(db, (await runOf(exerciseId)).id, {
      status: "RUNNER_ERROR",
      results: [],
    });
    await closeAndMark(db, { testId });
    expect((await stored(sittingId)).sitting.marks).toMatchObject({
      points: [0, null],
      total: null,
    });
    await teacher.papers.end({ testId });
    await expectError(
      teacher.papers.release({ testId, marks: true, answers: false }),
      "CONFLICT",
    );
    await teacher.papers.giveMarks({
      testId,
      sittingId,
      number: 2,
      points: 400,
    });
    await teacher.papers.release({ testId, marks: true, answers: true });
    expect((await student.papers.myResult({ testId }))?.total).toBe(400);
    // With the answers the exercise opens again, only for reading.
    expect(await student.exercises.open({ id: exerciseId })).toMatchObject({
      results: "all",
    });
    await expectDenied(
      student.exercises.handIn({
        id: exerciseId,
        language: "python",
        code: SOLUTION,
      }),
    );
  });

  it("belongs to the test: only teachers add it, and it goes with it", async () => {
    const { testId, exerciseId, input } = await newTest(fromNow(5));
    await expectDenied(
      mentor.papers.addExercise({ testId, exerciseId: original }),
    );
    const elsewhere = await as((await createClassroom()).instructor);
    await expectDenied(
      elsewhere.papers.addExercise({ testId, exerciseId: original }),
    );
    // The exercise of one test cannot be put into another one.
    const other = await newTest(fromNow(5));
    await expectError(
      teacher.papers.saveTest({
        ...other.input,
        testId: other.testId,
        paper: input.paper,
      }),
      "BAD_REQUEST",
    );

    const copy = await teacher.papers.copyTest({ testId });
    const { paper, opensAt } = await teacher.papers.getTest({
      testId: copy.id,
    });
    const copied = paper.parts[1]!.items[0]!.exercise!;
    expect(opensAt).toBeNull();
    expect(copied).not.toBe(exerciseId);
    expect(
      await db.attachment.count({ where: { id: copied, partOfId: copy.id } }),
    ).toBe(1);

    input.paper.parts.pop();
    await teacher.papers.saveTest({ ...input, testId });
    expect(await db.attachment.count({ where: { id: exerciseId } })).toBe(0);
    await teacher.papers.deleteTest({ testId: other.testId });
    expect(await db.attachment.count({ where: { id: other.exerciseId } })).toBe(
      0,
    );
    expect(await db.attachment.count({ where: { id: original } })).toBe(1);
  });
});
