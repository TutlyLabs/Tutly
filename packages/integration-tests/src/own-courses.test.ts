import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";

import { db } from "@tutly/db";

import type { Classroom } from "./harness/factories";
import type { Api } from "./harness/session";
import { expectDenied } from "./harness/expect";
import { createClassroom } from "./harness/factories";
import { fakeService } from "./harness/services";
import { anonymous, as } from "./harness/session";

const video = (id: string) => ({
  link: `https://youtu.be/${id.padEnd(11, "x")}`,
  title: `About ${id}`,
});
const COURSE = {
  title: "SQL from the beginning",
  madeBy: "Kaveri Codes",
  perWeek: 3,
  classes: ["tables", "queries", "joins"].map(video),
};

let room: Classroom;
let student: Api;
let friend: Api;

beforeAll(async () => {
  room = await createClassroom();
  [student, friend] = await Promise.all([as(room.student), as(room.classmate)]);
});

const make = async (more: Partial<typeof COURSE> = {}, api = student) => {
  const { id } = await api.ownCourses.create({ ...COURSE, ...more });
  return api.ownCourses.get({ courseId: id });
};
const titles = async (courseId: string, api = student) =>
  (await api.ownCourses.get({ courseId })).classes.map(({ title }) => title);

describe("an own course", () => {
  it("keeps the order of the links and begins with the first", async () => {
    const course = await make();
    expect(course).toMatchObject({
      title: COURSE.title,
      madeBy: "Kaveri Codes",
      perWeek: 3,
      isShared: false,
      notes: [],
    });
    expect(course.classes.map(({ number, title }) => [number, title])).toEqual([
      [1, "About tables"],
      [2, "About queries"],
      [3, "About joins"],
    ]);
    expect(course.nextClassId).toBe(course.classes[0]!.id);
    const map = await student.classPage.map({ courseId: course.id });
    expect(map.nextClassId).toBe(course.nextClassId);
  });

  it("is made once, however often a phone sends it", async () => {
    const input = { ...COURSE, idempotencyKey: randomUUID() };
    const made = await Promise.all(
      [1, 2, 3].map(() => student.ownCourses.create(input)),
    );
    expect(new Set(made.map(({ id }) => id)).size).toBe(1);
    expect(await titles(made[0]!.id)).toHaveLength(3);
  });

  it("takes only videos that our player can show", async () => {
    for (const link of [
      "https://example.edu/a.mp4",
      "https://www.youtube.com/playlist?list=PL123",
      "not a link",
    ]) {
      const classes = [{ link, title: "Something" }];
      await expect(make({ classes })).rejects.toMatchObject({
        code: "BAD_REQUEST",
      });
    }
  });

  it("plays in the page of a class, and remembers the place", async () => {
    const { id: courseId, classes } = await make();
    const { id: classId } = classes[0]!;
    const page = await student.classPage.get({ classId });
    expect(page).toMatchObject({
      title: "About tables",
      stage: "RECORDING",
      course: { id: courseId },
      place: { number: 1, total: 3 },
      next: { title: "About queries" },
    });
    await student.videos.saveProgress({
      videoId: page.video!.id,
      positionSec: 200,
      durationSec: 600,
    });
    const [first] = (await student.ownCourses.get({ courseId })).classes;
    expect(first).toMatchObject({ lengthSec: 600, resumeAtSec: 200 });

    await student.classPage.setDone({ classId, done: true });
    const after = await student.ownCourses.get({ courseId });
    expect(after.nextClassId).toBe(classes[1]!.id);
    const list = await student.ownCourses.list();
    expect(list[0]).toMatchObject({ id: courseId, total: 3, done: 1 });
  });

  it("earns nothing", async () => {
    const learner = room.outsider;
    const api = await as(learner);
    const { classes } = await make({}, api);
    const [{ id: classId }] = classes as [{ id: string }];
    const { video } = await api.classPage.get({ classId });
    await api.classPage.open({ classId });
    await api.videos.saveProgress({
      videoId: video!.id,
      positionSec: 60,
      playedSec: 60,
      seen: [[0, 60]],
    });
    await api.classPage.setDone({ classId, done: true });
    await new Promise((resolve) => setTimeout(resolve, 200));
    const where = { userId: learner.id };
    expect(await db.studyDay.count({ where })).toBe(0);
    expect(await db.pointEvent.count({ where })).toBe(0);
  });

  it("can be put in another order, renamed and shortened", async () => {
    const { id: courseId, classes } = await make();
    const [tables, queries, joins] = classes as [
      (typeof classes)[0],
      (typeof classes)[0],
      (typeof classes)[0],
    ];
    await student.notes.updateNote({
      objectId: queries.id,
      category: "CLASS",
      description: "WHERE throws out rows",
      tags: [],
    });
    expect((await student.ownCourses.get({ courseId })).notes).toEqual([
      { classId: queries.id, number: 2, text: "WHERE throws out rows" },
    ]);

    await student.ownCourses.change({
      courseId,
      perWeek: null,
      classes: [
        { id: joins.id, title: "Joins" },
        video("indexes"),
        { id: tables.id, title: tables.title },
      ],
    });
    const after = await student.ownCourses.get({ courseId });
    expect(after).toMatchObject({ title: COURSE.title, perWeek: null });
    expect(after.classes.map(({ title }) => title)).toEqual([
      "Joins",
      "About indexes",
      "About tables",
    ]);
    expect(after.classes[0]!.id).toBe(joins.id);
    expect(await db.class.count({ where: { id: queries.id } })).toBe(0);
    expect(await db.notes.count({ where: { objectId: queries.id } })).toBe(0);
  });

  it("goes away with everything in it", async () => {
    const { id: courseId, classes } = await make();
    const ids = { in: classes.map(({ id }) => id) };
    const videos = await db.video.findMany({
      where: { class: { some: { id: ids } } },
      select: { id: true },
    });
    await student.classPage.setDone({ classId: classes[0]!.id, done: true });
    await student.ownCourses.remove({ courseId });
    await expectDenied(student.ownCourses.get({ courseId }));
    const id = { in: videos.map((row) => row.id) };
    expect(await db.class.count({ where: { id: ids } })).toBe(0);
    expect(await db.video.count({ where: { id } })).toBe(0);
    expect(await db.videoProgress.count({ where: { videoId: id } })).toBe(0);
  });

  it("belongs to one student", async () => {
    const { id: courseId, classes } = await make();
    const change = { courseId, title: "Mine now" };
    for (const user of [room.classmate, room.mentor, room.instructor]) {
      const api = await as(user);
      await expectDenied(api.ownCourses.get({ courseId }));
      await expectDenied(api.ownCourses.change(change));
      await expectDenied(api.ownCourses.remove({ courseId }));
      await expectDenied(api.ownCourses.share({ courseId }));
      await expectDenied(api.classPage.get({ classId: classes[0]!.id }));
    }
    const { id: other } = await friend.ownCourses.create(COURSE);
    const [theirs] = (await friend.ownCourses.get({ courseId: other })).classes;
    // A class of somebody else in the list is not touched.
    await student.ownCourses.change({
      courseId,
      classes: [{ id: theirs!.id, title: "Taken" }, video("own")],
    });
    expect(await titles(courseId)).toEqual(["About own"]);
    expect((await titles(other, friend))[0]).toBe("About tables");
  });
});

describe("a shared course", () => {
  it("shows the classes and a first name, and is copied at zero", async () => {
    await db.user.update({
      where: { id: room.student.id },
      data: { name: "Ananya Rao" },
    });
    const { id: courseId, classes } = await make();
    await student.classPage.setDone({ classId: classes[0]!.id, done: true });
    const { key } = await student.ownCourses.share({ courseId });
    expect(key).toMatch(/^sql-from-the-beginning-\w{7}$/);
    expect(await student.ownCourses.share({ courseId })).toEqual({ key });

    const visitor = await anonymous();
    const shared = await visitor.ownCourses.shared({ key });
    expect(shared).toEqual({
      title: COURSE.title,
      madeBy: "Kaveri Codes",
      perWeek: 3,
      sharedBy: "Ananya",
      classes: COURSE.classes.map(({ title, link }) => ({
        title,
        lengthSec: null,
        src: `https://www.youtube.com/embed/${link.slice(-11)}`,
      })),
    });

    const { id } = await friend.ownCourses.take({ key, perWeek: 2 });
    const copy = await friend.ownCourses.get({ courseId: id });
    expect(copy).toMatchObject({ title: COURSE.title, perWeek: 2 });
    expect(copy.classes.map(({ doneAt }) => doneAt)).toEqual([
      null,
      null,
      null,
    ]);

    await student.ownCourses.stopSharing({ courseId });
    await expectDenied(visitor.ownCourses.shared({ key }));
    expect(await titles(id, friend)).toHaveLength(3);
  });

  it("is only for courses that students have made", async () => {
    const key = `college-${randomUUID().slice(0, 8)}`;
    await db.course.update({
      where: { id: room.course.id },
      data: { shareKey: key },
    });
    await expectDenied((await anonymous()).ownCourses.shared({ key }));
  });
});

describe("pasted links", () => {
  it("get their name and channel, in the same order", async () => {
    fakeService("https://www.youtube.com", ({ url }) => {
      const asked = new URL(url).searchParams.get("url") ?? "";
      return asked.includes("gone")
        ? new Response("", { status: 404 })
        : Response.json({ title: asked.slice(-11), author_name: "Kaveri" });
    });
    const found = await student.ownCourses.lookUp({
      links: [
        "https://youtu.be/aaaaaaaaaaa?t=9",
        "https://youtu.be/gonexxxxxxx",
        "https://example.edu/page",
        "https://www.youtube.com/playlist?list=PL_a_whole_list",
      ],
    });
    expect(found).toEqual([
      {
        link: "https://www.youtube.com/watch?v=aaaaaaaaaaa",
        kind: "YOUTUBE",
        title: "aaaaaaaaaaa",
        madeBy: "Kaveri",
        access: "OPEN",
      },
      expect.objectContaining({ title: null, access: "MISSING" }),
      expect.objectContaining({ kind: null, access: "UNKNOWN" }),
      expect.objectContaining({ kind: "PLAYLIST", title: "_whole_list" }),
    ]);
  });
});

describe("the daily list", () => {
  it("has the next class until the day has enough", async () => {
    const api = await as(room.outsider);
    const { id: courseId, classes } = await make({ title: "Guitar" }, api);
    const own = async () =>
      (await api.planner.courseWork()).items
        .filter(({ course }) => course.id === courseId)
        .map(({ classNumber, doneAt }) => [classNumber, doneAt !== null]);
    expect((await api.planner.courseWork()).items).toContainEqual(
      expect.objectContaining({ title: "About tables", isOwn: true }),
    );
    expect(await own()).toEqual([[1, false]]);
    await api.classPage.setDone({ classId: classes[0]!.id, done: true });
    expect(await own()).toEqual([[1, true]]);
    await api.ownCourses.change({ courseId, perWeek: null });
    await api.classPage.setDone({ classId: classes[0]!.id, done: false });
    expect(await own()).toEqual([]);
  });
});
