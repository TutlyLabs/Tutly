import { beforeAll, describe, expect, it } from "vitest";

import type { ContentOf, QuestionContent } from "@tutly/utils/papers";
import { db } from "@tutly/db";
import { fingerprintOf } from "@tutly/utils/papers";
import { readPasted } from "@tutly/utils/papers/import";

import type { Classroom } from "./harness/factories";
import type { Api } from "./harness/session";
import { expectDenied, expectError } from "./harness/expect";
import { createClassroom, createUser } from "./harness/factories";
import { createPaper, fromNow, QUESTIONS, seat } from "./harness/papers";
import { as } from "./harness/session";

const choice = (text: string, right = "1"): ContentOf<"SINGLE_CHOICE"> => ({
  kind: "SINGLE_CHOICE",
  text,
  body: {
    options: [
      { id: "1", text: "yes" },
      { id: "2", text: "no" },
    ],
  },
  answer: { right: [right] },
});

describe("the question bank", () => {
  let room: Classroom;
  let teacher: Api;
  let colleague: Api;

  beforeAll(async () => {
    room = await createClassroom();
    const other = await createUser(room.organization, { role: "INSTRUCTOR" });
    [teacher, colleague] = await Promise.all([as(room.instructor), as(other)]);
  });

  const save = async (
    content: QuestionContent,
    more: Partial<Parameters<Api["questions"]["save"]>[0]> = {},
    api = teacher,
  ) => {
    const saved = await api.questions.save({ content, ...more });
    if (saved.state !== "SAVED") throw new Error(saved.state);
    return saved.id;
  };

  it("keeps every kind and gives it back as it was", async () => {
    for (const content of Object.values(QUESTIONS)) {
      const id = await save(content, { topic: "Kinds" });
      const { content: back, tests } = await teacher.questions.get({ id });
      expect(back).toEqual(content);
      expect(tests).toEqual([]);
    }
    await expect(
      teacher.questions.save({ content: choice("Real?", "9") }),
    ).rejects.toThrow("not one of the options");
  });

  it("is shared in the college, except what is kept private", async () => {
    const shared = await save(choice("Shared?"), { topic: "Sharing" });
    const secret = await save(choice("Private?"), {
      topic: "Sharing",
      isShared: false,
    });
    const listed = async (api: Api) =>
      (await api.questions.list({ topic: "Sharing" })).items.map(
        ({ id }) => id,
      );
    expect(await listed(teacher)).toEqual([secret, shared]);
    expect(await listed(colleague)).toEqual([shared]);
    await expectDenied(colleague.questions.get({ id: secret }));
    // A colleague changes a copy and never the original.
    const changed = await colleague.questions.save({
      id: shared,
      content: choice("Shared, better?"),
      topic: "Sharing",
    });
    expect(changed).toMatchObject({ state: "SAVED", isNew: true });
    const { content } = await teacher.questions.get({ id: shared });
    expect(content.text).toBe("Shared?");
  });

  it("finds questions, and counts them by topic", async () => {
    const about = { subject: "Biology", topic: "Cells" };
    await save(choice("What is a nucleus?"), { ...about, difficulty: "HARD" });
    await save(choice("What is a membrane?"), about);
    const list = await teacher.questions.list({
      search: "NUCLEUS",
      subject: "Biology",
    });
    expect(list).toMatchObject({ total: 1, items: [{ difficulty: "HARD" }] });
    // The list never says what is right.
    expect(JSON.stringify(list)).not.toContain('"answer"');
    expect(await teacher.questions.topics()).toContainEqual({
      ...about,
      questions: 2,
    });
    expect(await teacher.questions.choose({ topic: "Cells" })).toHaveLength(2);
  });

  it("asks before it changes what students have answered", async () => {
    const id = await save(choice("Is it so?"));
    const paper = await createPaper(room, { kinds: [] });
    paper.parts[0]!.items.push({ id: "a", question: id, points: 100 });
    const { id: testId } = await teacher.papers.saveTest({
      courseId: room.course.id,
      title: "Short test",
      opensAt: fromNow(-1),
      closesAt: fromNow(60),
      minutes: null,
      paper,
    });
    // Nobody has started, so it simply changes.
    await save(choice("Is it really so?"), { id });
    const student = await as(room.student);
    await student.papers.enter({ testId, seat: seat("a") });

    const corrected = choice("Is it really so?", "2");
    expect(
      await teacher.questions.save({ id, content: corrected }),
    ).toMatchObject({
      state: "ANSWERED",
      tests: [{ id: testId, title: "Short test", isStarted: true }],
    });
    const { items } = await teacher.questions.list({ search: "really so" });
    expect(items).toMatchObject([{ id, tests: 1, usedAt: expect.any(Date) }]);
    const longer = structuredClone(corrected);
    longer.body.options.push({ id: "3", text: "maybe" });
    await expectError(
      teacher.questions.save({ id, content: longer, mode: "fix" }),
      "CONFLICT",
    );
    const copy = await teacher.questions.save({
      id,
      content: longer,
      mode: "copy",
    });
    expect(copy).toMatchObject({ isNew: true, recount: [] });
    expect(
      await teacher.questions.save({ id, content: corrected, mode: "fix" }),
    ).toMatchObject({ id, isNew: false, recount: [{ id: testId }] });
    // Marks and topic are not what was asked, so they never need a word.
    expect(
      await teacher.questions.save({ id, content: corrected, points: 50 }),
    ).toMatchObject({ state: "SAVED", recount: [] });
  });

  it("takes an import without doubles and says what was left out", async () => {
    const known = choice("Known already?");
    await save(known, { topic: "Import" });
    const { questions } = readPasted(
      [
        "1. Known already?\nA) yes\nB) no\nAnswer: A",
        "2. New one?\nA) yes\nB) no\nAnswer: B",
        "3. New one?\nA) no\nB) yes\nAnswer: A",
        "4. Blank ___?\nAnswer: word",
      ].join("\n"),
    );
    const read = questions.map(({ question }) => question!);
    expect(
      await teacher.questions.findDoubles({
        fingerprints: read.map(({ content }) => fingerprintOf(content)),
      }),
    ).toHaveLength(1);

    const broken = { content: choice("Broken?", "9") };
    const result = await teacher.questions.import({
      questions: [...read, broken],
    });
    expect(result.doubles).toEqual([0, 2]);
    expect(result.refused).toMatchObject([{ index: 4 }]);
    expect(result.added).toHaveLength(2);
    const { items } = await teacher.questions.list({ limit: 2 });
    expect(items.map(({ text }) => text)).toEqual(["New one?", "Blank ___?"]);

    const again = await teacher.questions.import({
      questions: [read[0]!],
      withDoubles: true,
    });
    expect(again.added).toHaveLength(1);
    expect(
      await teacher.questions.undoImport({ importId: result.importId }),
    ).toEqual({ removed: 2, kept: 0 });
    await colleague.questions.undoImport({ importId: again.importId });
    expect(
      await db.question.count({ where: { importId: again.importId } }),
    ).toBe(1);
  });

  it("puts questions away, and keeps them in their tests", async () => {
    const id = await save(choice("Old?"), { topic: "Archive" });
    expect(
      await colleague.questions.archive({ ids: [id], isArchived: true }),
    ).toEqual({ count: 0 });
    await teacher.questions.archive({ ids: [id], isArchived: true });
    expect((await teacher.questions.list({ topic: "Archive" })).total).toBe(0);
    expect(
      (await teacher.questions.list({ topic: "Archive", isArchived: true }))
        .total,
    ).toBe(1);
  });

  it("is only for teachers of the same college", async () => {
    const id = await save(choice("Ours?"));
    const elsewhere = await createClassroom();
    const outside = await as(elsewhere.instructor);
    await expectDenied(outside.questions.get({ id }));
    await expectDenied(
      outside.questions.save({ id, content: choice("Mine?") }),
    );
    expect((await outside.questions.list({})).total).toBe(0);
    await outside.questions.archive({ ids: [id], isArchived: true });
    expect((await teacher.questions.get({ id })).archivedAt).toBeNull();

    for (const user of [room.student, room.mentor]) {
      const api = await as(user);
      await expectDenied(api.questions.list({}));
      await expectDenied(api.questions.get({ id }));
      await expectDenied(api.questions.save({ content: choice("Hi?") }));
      await expectDenied(
        api.questions.import({ questions: [{ content: choice("Hi?") }] }),
      );
    }
  });
});
