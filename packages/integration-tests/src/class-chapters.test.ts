import { beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@tutly/db";

import type { Classroom, TestUser } from "./harness/factories";
import type { Api } from "./harness/session";
import { DRIVE } from "./harness/course";
import { expectDenied } from "./harness/expect";
import { createClassroom } from "./harness/factories";
import { fakeService } from "./harness/services";
import { as } from "./harness/session";

const YOUTUBE = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";
const intro = { at: 0, title: "Intro" };
const stack = { at: 400, title: "The call stack" };

let room: Classroom;
let instructor: Api;
beforeEach(async () => {
  room = await createClassroom();
  instructor = await as(room.instructor);
});

const chaptersFor = async (user: TestUser, id = room.cls.id) =>
  (await (await as(user)).classes.getClassDetails({ id })).video.chapters;

const save = (over: object = {}) =>
  instructor.classes.updateClass({
    classId: room.cls.id,
    courseId: room.course.id,
    classTitle: "Class",
    videoLink: YOUTUBE,
    videoType: "YOUTUBE",
    ...over,
  });

describe("chapters of a class", () => {
  it("are written by staff and read by everybody in the course", async () => {
    const classId = room.cls.id;
    expect(await chaptersFor(room.student)).toEqual([]);
    await instructor.classPage.setChapters({
      classId,
      chapters: [stack, { at: 0, title: "  Intro " }, { at: 400, title: "x" }],
    });
    expect(await chaptersFor(room.student)).toEqual([intro, stack]);
    expect(await chaptersFor(room.mentor)).toEqual([intro, stack]);

    await instructor.classPage.setChapters({ classId, chapters: [] });
    expect(await chaptersFor(room.student)).toEqual([]);
  });

  it("can be added while watching, by two people at once", async () => {
    const classId = room.cls.id;
    const add = (at: number, title: string) =>
      instructor.classPage.addChapter({ classId, at, title });
    await Promise.all([
      add(400, "The call stack"),
      add(0, "Start"),
      add(9, "x"),
    ]);
    expect(await add(0, "Intro")).toEqual([
      intro,
      { at: 9, title: "x" },
      stack,
    ]);
  });

  it("come with a new class, and leave with the old video", async () => {
    const { id } = await instructor.classes.createClass({
      courseId: room.course.id,
      classTitle: "The event loop",
      videoLink: DRIVE,
      videoType: "DRIVE",
      chapters: [stack, intro],
    });
    expect(await chaptersFor(room.student, id)).toEqual([intro, stack]);

    await save({ chapters: [intro] });
    await save({ classTitle: "Another name" });
    expect(await chaptersFor(room.student)).toEqual([intro]);
    await save({ videoLink: `${YOUTUBE}_`, chapters: [stack] });
    expect(await chaptersFor(room.student)).toEqual([stack]);
    await save({ videoLink: DRIVE, videoType: "DRIVE" });
    expect(await chaptersFor(room.student)).toEqual([]);
  });

  it("stay, like every place in it, when only the link looks different", async () => {
    await save({ chapters: [intro, stack] });
    await db.videoProgress.create({
      data: {
        userId: room.student.id,
        videoId: room.cls.videoId,
        positionSec: 300,
      },
    });
    await save({ videoLink: "https://youtu.be/dQw4w9WgXcQ?si=share" });
    expect(await chaptersFor(room.student)).toEqual([intro, stack]);
    const { videos } = await as(room.student);
    expect(
      await videos.getProgress({ videoId: room.cls.videoId }),
    ).toMatchObject({ positionSec: 300, watched: [] });
  });

  it("ignore what an older version may have stored", async () => {
    await db.video.update({
      where: { id: room.cls.videoId },
      data: { timeStamps: { "0:00": "Intro" } },
    });
    expect(await chaptersFor(room.student)).toEqual([]);
  });

  it("can only be changed by those who run the course", async () => {
    const other = await createClassroom();
    for (const user of [room.student, room.mentor, other.instructor]) {
      const { classPage } = await as(user);
      const classId = room.cls.id;
      await expectDenied(classPage.setChapters({ classId, chapters: [intro] }));
      await expectDenied(classPage.addChapter({ classId, ...intro }));
    }
    expect(await chaptersFor(room.student)).toEqual([]);
  });
});

describe("looking up a link", () => {
  const lookUp = (link: string) => instructor.classPage.lookUpLink({ link });

  it("finds the title of a YouTube video", async () => {
    const calls = fakeService("https://www.youtube.com", () =>
      Response.json({ title: "The event loop", author_name: "Kaveri" }),
    );
    expect(await lookUp("youtu.be/dQw4w9WgXcQ?t=5")).toMatchObject({
      link: { kind: "YOUTUBE", id: "dQw4w9WgXcQ" },
      title: "The event loop",
      madeBy: "Kaveri",
      access: "OPEN",
    });
    expect(new URL(calls[0]!.url).searchParams.get("url")).toBe(YOUTUBE);
  });

  it("reads the chapters from the description, once there is a key", async () => {
    fakeService("https://www.youtube.com", () =>
      Response.json({ title: "The event loop" }),
    );
    const calls = fakeService("https://www.googleapis.com", () =>
      Response.json({
        items: [
          {
            snippet: {
              description:
                "What runs first?\n\n0:00 Intro\n6:40 The stack\n\nSubscribe!",
            },
            contentDetails: { duration: "PT1H2M3S" },
          },
        ],
      }),
    );
    expect(await lookUp(YOUTUBE)).toMatchObject({ chapters: [] });
    expect(calls).toHaveLength(0);

    vi.stubEnv("YOUTUBE_API_KEY", "a-key");
    try {
      expect(await lookUp(YOUTUBE)).toMatchObject({
        title: "The event loop",
        lengthSec: 3723,
        chapters: [
          { at: 0, title: "Intro" },
          { at: 400, title: "The stack" },
        ],
      });
      expect(calls[0]?.headers.get("x-goog-api-key")).toBe("a-key");
      expect(calls[0]?.url).not.toContain("a-key");

      fakeService(
        "https://www.googleapis.com",
        () => new Response("quota", { status: 403 }),
      );
      expect(await lookUp(YOUTUBE)).toMatchObject({
        title: "The event loop",
        access: "OPEN",
        chapters: [],
      });
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it.each([
    [200, "OPEN", "Class & 52"],
    [302, "PRIVATE", null],
    [404, "MISSING", null],
    [500, "UNKNOWN", null],
  ])("says who can open a file in Drive: %i", async (status, access, title) => {
    fakeService(
      "https://drive.google.com",
      () =>
        new Response("<title>Class &amp; 52.mp4 - Google Drive</title>", {
          status,
          headers: { location: "https://accounts.google.com/ServiceLogin" },
        }),
    );
    expect(await lookUp(DRIVE)).toMatchObject({ access, title });
  });

  it("asks nobody about other pages, and works while a service is down", async () => {
    expect(await lookUp("https://example.edu/a.mp4")).toEqual({
      link: { kind: "OTHER", url: "https://example.edu/a.mp4" },
      title: null,
      madeBy: null,
      access: "UNKNOWN",
      chapters: [],
      lengthSec: null,
    });
    expect(await lookUp("not a link")).toMatchObject({ link: null });
    fakeService("https://www.youtube.com", () => {
      throw new Error("offline");
    });
    expect(await lookUp(YOUTUBE)).toMatchObject({ access: "UNKNOWN" });
  });

  it("is for staff", async () => {
    for (const user of [room.student, room.mentor])
      await expectDenied((await as(user)).classPage.lookUpLink({ link: "x" }));
  });
});
