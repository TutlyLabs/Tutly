import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import type { User } from "@tutly/db";
import { deleteOldDrafts, DRAFT_LIMITS } from "@tutly/api/lib/drafts";
import { db } from "@tutly/db";

import type { Classroom } from "./harness/factories";
import { callAs, createWorld, ist } from "./harness/engagement";
import { createClassroom } from "./harness/factories";
import { useFeatureSwitches } from "./harness/feature-switches";
import { as } from "./harness/session";

useFeatureSwitches("shared");

describe("playground drafts", () => {
  let room: Classroom;
  let place: { assignmentId: string };

  const START = new Date("2026-12-16T10:00:00Z");
  const later = (seconds: number) =>
    vi.setSystemTime(new Date(START.getTime() + seconds * 1000));
  const drafts = async (user: Pick<User, "id">) => (await as(user)).drafts;

  beforeAll(async () => {
    room = await createClassroom();
  });
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: START });
    await db.playgroundDraft.deleteMany({
      where: { userId: room.student.id },
    });
    place = { assignmentId: room.assignment.id };
  });
  afterEach(() => vi.useRealTimers());

  const code = (text: string) => ({ "/index.html": text });
  const read = async (
    api: Awaited<ReturnType<typeof drafts>>,
    where: Parameters<typeof api.get>[0]["place"] = place,
  ) => (await api.get({ place: where })).draft;

  it("come back as they were saved", async () => {
    const api = await drafts(room.student);
    expect(await read(api)).toBeNull();
    const files = { "/index.html": "<h1>नमस्ते</h1>", "/a/app.js": "" };
    expect(await api.save({ place, files, basedOn: null })).toEqual({
      status: "SAVED",
      version: 1,
      savedAt: START,
    });
    later(5);
    await api.save({ place, files: { ...files, "/b.css": "p{}" }, basedOn: 1 });
    expect(await read(api)).toMatchObject({
      version: 2,
      files: { ...files, "/b.css": "p{}" },
    });
    expect(await api.list()).toMatchObject([
      { assignment: { id: room.assignment.id, title: room.assignment.title } },
    ]);
    await api.discard({ place });
    expect(await read(api)).toBeNull();
  });

  it("are not overwritten by an old tab", async () => {
    const api = await drafts(room.student);
    await api.save({ place, files: code("one"), basedOn: null });
    later(5);
    const answers = await Promise.all(
      ["two", "three", "four"].map((text) =>
        api.save({ place, files: code(text), basedOn: 1 }),
      ),
    );
    expect(answers.map((one) => one.status).sort()).toEqual([
      "OUTDATED",
      "OUTDATED",
      "SAVED",
    ]);
    later(10);
    const old = await api.save({ place, files: code("old"), basedOn: null });
    expect(old).toMatchObject({ status: "OUTDATED", version: 2 });
    expect((await read(api))?.files).not.toEqual(code("old"));
  });

  it("can be saved twice at once the first time", async () => {
    const api = await drafts(room.student);
    const answers = await Promise.all(
      ["a", "b"].map((text) =>
        api.save({ place, files: code(text), basedOn: null }),
      ),
    );
    expect(answers.map((one) => one.status).sort()).toEqual([
      "OUTDATED",
      "SAVED",
    ]);
  });

  it("do not count a save without a change", async () => {
    const api = await drafts(room.student);
    await api.save({ place, files: code("one"), basedOn: null });
    expect(
      await api.save({ place, files: code("one"), basedOn: null }),
    ).toMatchObject({ status: "SAVED", version: 1 });
  });

  it("are used by the screen where they are switched on", async () => {
    const world = await createWorld();
    const student = await world.addStudent();
    const work = await world.addWork();
    const api = await drafts(student);
    const isOn = async (where: Parameters<typeof api.get>[0]["place"]) =>
      (await api.get({ place: where })).isOn;
    const [assigned, free] = [
      { assignmentId: work.id },
      { template: "html-css-js" },
    ];
    expect([await isOn(assigned), await isOn(free)]).toEqual([false, false]);
    await world.switchOn(["engagement.playgroundDrafts"], {
      courseId: world.courseId,
    });
    expect([await isOn(assigned), await isOn(free)]).toEqual([true, true]);
    // Another course is on, but not the one this work belongs to.
    expect(await isOn({ assignmentId: room.assignment.id })).toBe(false);
  });

  it("can be several of one template, each named after its own heading", async () => {
    const world = await createWorld();
    const api = callAs(await world.addStudent()).drafts;
    const react = { template: "react" };
    const page = (heading: string) => ({ "/App.js": `<h1>${heading}</h1>` });
    const places = [react, { ...react, name: "a1" }, { ...react, name: "b2" }];
    for (const [at, place] of places.entries()) {
      later(at * 10);
      const files = page(at === 0 ? "Hello world" : `Shop ${at}`);
      await api.save({ place, files, basedOn: null });
    }
    expect(await api.list()).toMatchObject([
      { place: { ...react, name: "b2" }, title: "Shop 2", assignment: null },
      { place: { ...react, name: "a1" }, title: "Shop 1" },
      { place: react, title: null },
    ]);
    later(40);
    await api.save({ place: places[1]!, files: page("Till"), basedOn: 1 });
    expect((await api.list())[0]).toMatchObject({ title: "Till" });
    expect(await read(api, places[2])).toMatchObject({ files: page("Shop 2") });
  });

  it("leave the list once the work is handed in", async () => {
    const world = await createWorld();
    const student = await world.addStudent();
    const work = await world.addWork();
    const place = { assignmentId: work.id };
    const api = callAs(student).drafts;
    const handIn = (seconds: number) =>
      world.submit(
        student,
        work.id,
        new Date(START.getTime() + seconds * 1000),
      );
    await handIn(-60);
    await api.save({ place, files: code("next try"), basedOn: null });
    expect(await api.list()).toMatchObject([
      { place, assignment: { id: work.id, courseId: world.courseId } },
    ]);
    await handIn(60);
    expect(await api.list()).toEqual([]);
    later(120);
    await api.save({ place, files: code("better"), basedOn: 1 });
    expect(await api.list()).toHaveLength(1);
  });

  it("can be opened by link at the same college, until it is taken back", async () => {
    const world = await createWorld();
    const [owner, friend] = [
      await world.addStudent(),
      await world.addStudent(),
    ];
    const stranger = await (await createWorld()).addStudent();
    const [mine, theirs] = [callAs(owner).drafts, callAs(friend).drafts];
    const place = { template: "html-css-js", name: "a1" };
    await expect(mine.share({ place })).rejects.toMatchObject({
      code: "PRECONDITION_FAILED",
    });
    await mine.save({ place, files: code("<h1>Shop</h1>"), basedOn: null });
    later(30);
    const { shareId } = await mine.share({ place });
    expect(await mine.share({ place })).toEqual({ shareId });
    expect((await mine.list())[0]).toMatchObject({ savedAt: START });

    await mine.save({ place, files: code("<h1>Till</h1>"), basedOn: 1 });
    expect(await theirs.shared({ shareId })).toEqual({
      place,
      title: "Till",
      files: code("<h1>Till</h1>"),
      savedAt: new Date(START.getTime() + 30_000),
      by: { name: owner.name },
      isOwn: false,
    });
    expect(await mine.shared({ shareId })).toMatchObject({ isOwn: true });
    const gone = { code: "NOT_FOUND" };
    await expect(
      callAs(stranger).drafts.shared({ shareId }),
    ).rejects.toMatchObject(gone);

    // Nobody can take back the link of somebody else.
    await theirs.unshare({ place });
    expect(await theirs.shared({ shareId })).toMatchObject({ place });
    await mine.unshare({ place });
    await expect(theirs.shared({ shareId })).rejects.toMatchObject(gone);
    expect((await mine.share({ place })).shareId).not.toBe(shareId);
  });

  it("have limits on size and speed", async () => {
    const api = await drafts(room.student);
    const tooMany = Object.fromEntries(
      Array.from({ length: DRAFT_LIMITS.files + 1 }, (_, i) => [`/${i}`, ""]),
    );
    const big = "x".repeat(DRAFT_LIMITS.bytes);
    for (const files of [tooMany, code(big), { ["/".repeat(300)]: "" }]) {
      await expect(
        api.save({ place, files, basedOn: null }),
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    }
    await api.save({ place, files: code("one"), basedOn: null });
    later(1);
    await expect(
      api.save({ place, files: code("two"), basedOn: 1 }),
    ).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });
  });

  it("belong to one person, in a course they are in", async () => {
    const api = await drafts(room.student);
    await api.save({ place, files: code("mine"), basedOn: null });
    for (const person of [room.classmate, room.mentor, room.instructor])
      expect(await read(await drafts(person))).toBeNull();
    await expect(
      (await drafts(room.outsider)).save({
        place,
        files: code("x"),
        basedOn: null,
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("survive the assignment, and are cleaned up after half a year", async () => {
    const world = await createWorld();
    const student = await world.addStudent();
    const work = await world.addWork();
    const own = { assignmentId: work.id };
    const api = await drafts(student);
    await api.save({ place: own, files: code("kept"), basedOn: null });
    await db.attachment.delete({ where: { id: work.id } });
    expect(await read(api, own)).toMatchObject({
      files: code("kept"),
    });
    const free = { template: "react" };
    await api.save({ place: free, files: code("free"), basedOn: null });
    expect((await api.list()).map((draft) => draft.key).sort()).toEqual([
      `assignment:${work.id}`,
      "free:react",
    ]);

    const day = 24 * 60 * 60 * 1000;
    const end = START.getTime() + DRAFT_LIMITS.keepDays * day;
    await deleteOldDrafts(db, new Date(end));
    expect(await api.list()).toHaveLength(2);
    await deleteOldDrafts(db, new Date(end + 1));
    expect(await api.list()).toEqual([]);
  });

  it("count as study where points are on, and only when written", async () => {
    const world = await createWorld();
    await world.switchOn(["engagement.points"], {
      courseId: world.courseId,
    });
    const student = await world.addStudent();
    const work = await world.addWork();
    const api = await drafts(student);
    const minute = (at: number) =>
      vi.setSystemTime(new Date(ist("2026-12-16").getTime() + at * 60_000));
    const writtenSec = async () =>
      (
        await db.studyDay.findFirst({
          where: { userId: student.id },
          select: { writtenSec: true },
        })
      )?.writtenSec ?? 0;
    const starter = Array.from({ length: 60 }, (_, i) => `const v${i} = ${i};`);
    const own = { assignmentId: work.id };
    const save = (lines: string[], basedOn: number | null) =>
      api.save({ place: own, files: code(lines.join("\n")), basedOn });

    minute(0);
    await save(starter, null);
    minute(1);
    const typed = [...starter, "function total(list) { return list.length }"];
    await save(typed, 1);
    await vi.waitFor(async () => expect(await writtenSec()).toBe(90));
    minute(5);
    await save([...typed, "console.log(total([v1, v2, v3]))"], 2);
    await vi.waitFor(async () => expect(await writtenSec()).toBe(162));
    // Free practice counts too, on the same clock.
    minute(9);
    const place = { template: "html-css-js" };
    await api.save({ place, files: code("<main></main>"), basedOn: null });
    const page = "<main><h1>A page I made</h1></main>";
    vi.setSystemTime(Date.now() + 5000);
    await api.save({ place, files: code(page), basedOn: 1 });
    await vi.waitFor(async () => expect(await writtenSec()).toBe(207));
  });
});
