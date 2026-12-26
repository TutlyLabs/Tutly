import { beforeEach, describe, expect, it } from "vitest";

import { db } from "@tutly/db";

import type { Classroom } from "./harness/factories";
import type { Api } from "./harness/session";
import { check } from "./harness/exercises";
import { createClassroom } from "./harness/factories";
import { as } from "./harness/session";

let room: Classroom;
let instructor: Api;
let mentor: Api;
let student: Api;

beforeEach(async () => {
  room = await createClassroom();
  [instructor, mentor, student] = (await Promise.all(
    [room.instructor, room.mentor, room.student].map(as),
  )) as [Api, Api, Api];
});

type Save = Parameters<Api["exercises"]["save"]>[0];

const write = (changes: Partial<Save> = {}, topics = ["Lists"]): Save => ({
  courseId: room.course.id,
  title: "Add the numbers",
  exercise: {
    kind: "PROGRAM",
    languages: ["python"],
    topics,
    difficulty: "EASY",
  },
  tests: [
    { input: "1 2", expected: "3", isHidden: false, points: 5 },
    { input: "0 0", expected: "0", isHidden: true, points: 5 },
  ],
  isOnlyPractice: true,
  ...changes,
});
const save = async (...input: Parameters<typeof write>) =>
  (await instructor.exercises.save(write(...input))).id;

const handIn = async (id: string, ...ends: ("PASSED" | "CRASHED")[]) => {
  const attempt = await student.exercises.handIn({
    id,
    language: "python",
    code: "print(3)",
  });
  await check(attempt.id, ends);
};

describe("the list to practise", () => {
  it("shows what is there, and how far the student is", async () => {
    const [solved, tried, begun, fresh] = [
      await save({ title: "Solved" }),
      await save({ title: "Tried" }),
      await save({ title: "Begun" }, ["Loops"]),
      await save({ title: "Fresh" }, []),
    ];
    await handIn(solved, "PASSED", "CRASHED");
    await handIn(solved, "PASSED", "PASSED");
    await handIn(tried, "PASSED", "CRASHED");
    await student.exercises.saveCode({
      id: begun,
      language: "python",
      codes: { python: "pri" },
      basedOn: null,
    });

    const { exercises, courses } = await student.exercises.practice();
    expect(courses).toEqual([{ id: room.course.id, title: room.course.title }]);
    expect(exercises.map(({ id }) => id)).toEqual([
      solved,
      tried,
      begun,
      fresh,
    ]);
    expect(exercises).toMatchObject([
      { isSolved: true, passed: 2, total: 2, topics: ["Lists"] },
      { isSolved: false, passed: 1, total: 2, difficulty: "EASY" },
      { isSolved: false, passed: null, topics: ["Loops"] },
      { isSolved: false, passed: null, savedAt: null, topics: [] },
    ]);
    expect(exercises[2]!.savedAt).toBeInstanceOf(Date);
    expect(exercises[0]!.handedInAt).toBeInstanceOf(Date);

    // Teachers see how many have solved each one.
    for (const api of [instructor, mentor])
      expect((await api.exercises.practice()).exercises).toMatchObject([
        { tried: 1, solved: 1 },
        { tried: 1, solved: 0 },
        { tried: 0, solved: 0 },
        { tried: 0, solved: 0 },
      ]);
    const outsider = await as(room.outsider);
    expect((await outsider.exercises.practice()).exercises).toEqual([]);
  });

  it("saves code however many drafts there are already", async () => {
    const id = await save();
    await db.playgroundDraft.createMany({
      data: Array.from({ length: 210 }, (_, index) => ({
        userId: room.student.id,
        key: `free:react:n${index}`,
        files: {},
      })),
    });
    const saved = await student.exercises.saveCode({
      id,
      language: "python",
      codes: { python: "pri" },
      basedOn: null,
    });
    expect(saved).toMatchObject({ status: "SAVED", version: 1 });
  });

  it("is no assignment: not to do, not for marks", async () => {
    const before = await student.menu.student();
    expect(before.practice).toBe(false);
    const id = await save();
    const after = await student.menu.student();
    expect(after).toMatchObject({ practice: true, openWork: before.openWork });
    expect((await instructor.menu.staff()).practice).toBe(true);
    expect((await instructor.exercises.forEditing({ id })).isOnlyPractice).toBe(
      true,
    );
    await handIn(id, "PASSED", "CRASHED");
    const { work } = await instructor.staffWork.overview();
    expect(work.map((row) => row.id)).not.toContain(id);
    const [mine] = await instructor.exercises.own({});
    expect(mine?.id).toBe(id);
    const forAgents = await instructor.agent.assignments.list({
      courseId: room.course.id,
    });
    expect(forAgents.map((row) => row.id)).not.toContain(id);
  });

  it("can be an assignment as well", async () => {
    const assignment = write({ isOnlyPractice: false, title: "Both" });
    const id = await save({
      ...assignment,
      exercise: { ...assignment.exercise, isPractice: true },
    });
    const only = await save({ isOnlyPractice: false, title: "Not here" });
    const { exercises } = await student.exercises.practice();
    expect(exercises.map((one) => one.id)).toEqual([id]);
    const { work } = await instructor.staffWork.overview();
    expect(work.map((row) => row.id)).toEqual(
      expect.arrayContaining([id, only]),
    );

    // Marks that students have are not taken away.
    await handIn(id, "PASSED", "PASSED");
    await expect(
      instructor.exercises.save(write({ id, title: "Both" })),
    ).rejects.toThrow("it stays an assignment");
  });

  it("leads from one exercise of a topic to the next", async () => {
    const [first, second] = [
      await save({ title: "One" }),
      await save({ title: "Two" }),
    ];
    await save({ title: "Elsewhere" }, ["Loops"]);
    await handIn(first, "PASSED", "PASSED");
    const around = await student.exercises.around({ id: first });
    expect(around).toMatchObject({
      class: null,
      topic: "Lists",
      exercises: [
        { id: first, isSolved: true },
        { id: second, isSolved: false },
      ],
    });
  });
});
