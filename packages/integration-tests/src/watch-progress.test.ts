import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@tutly/db";

import type { VideoData } from "./harness/course";
import { addClass, ago, createRoom, DAY, MINUTE, NOW } from "./harness/course";
import { expectDenied } from "./harness/expect";
import { createOrganization, createUser } from "./harness/factories";
import { as } from "./harness/session";

const tick = (ms: number) => vi.setSystemTime(Date.now() + ms);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: NOW });
});
afterEach(() => {
  vi.useRealTimers();
});

const YOUTUBE: VideoData = {
  videoType: "YOUTUBE",
  videoLink: "https://youtu.be/dQw4w9WgXcQ",
};

type Part = [number, number];

/** A student who has just opened a class with a video of ten minutes. */
async function scene(video: VideoData = YOUTUBE) {
  const room = await createRoom();
  const cls = await addClass(room.course, ago(DAY), {}, video);
  const { videoId } = cls;
  const api = await as(room.student);
  await api.classPage.open({ classId: cls.id });
  const save = (positionSec: number, seen: Part[] = [], playedSec = 60) =>
    api.videos.saveProgress({
      videoId,
      positionSec,
      durationSec: 600,
      playedSec,
      seen,
    });
  const stored = () =>
    db.videoProgress.findFirstOrThrow({ where: { videoId } });
  /** Someone at the keyboard changes the link in the form for a class. */
  const relink = async (videoLink: string) =>
    (await as(room.instructor)).classes.updateClass({
      classId: cls.id,
      courseId: room.course.id,
      classTitle: cls.title,
      createdAt: cls.createdAt.toISOString(),
      videoLink,
      videoType: "YOUTUBE",
    });
  return { room, cls, videoId, api, save, stored, relink };
}

describe("a report from a player", () => {
  it("adds the parts that were played, each once", async () => {
    const { save, stored } = await scene();
    const reports: [number, Part][] = [
      [60, [0, 60]],
      [120, [30, 120]],
      [400, [340, 400]],
    ];
    for (const [at, part] of reports) {
      tick(MINUTE);
      await save(at, [part]);
    }
    expect(await stored()).toMatchObject({
      positionSec: 400,
      watchedRanges: [
        [0, 120],
        [340, 400],
      ],
      completedAt: null,
    });
  });

  it("is not believed beyond double speed", async () => {
    const { save, stored } = await scene();
    tick(MINUTE);
    await save(600, [[0, 600]]);
    expect((await stored()).watchedRanges).toEqual([[0, 120]]);
  });

  it("cannot claim a whole video after a day away", async () => {
    const { save, stored } = await scene();
    tick(DAY);
    const { doneAt } = await save(600, [[0, 600]]);
    expect(doneAt).toBeNull();
    expect((await stored()).watchedRanges).toEqual([[0, 360]]);
  });

  it("gains nothing by coming often", async () => {
    const { save, stored } = await scene();
    for (let at = 0; at < 200; at += 10) await save(at + 10, [[at, at + 10]]);
    expect((await stored()).watchedRanges).toBeNull();
  });

  it("finishes the video at nine tenths, for good", async () => {
    const { save, stored } = await scene();
    const answers = [];
    for (let at = 0; at < 540; at += 60) {
      tick(MINUTE);
      answers.push((await save(at + 60, [[at, at + 60]])).doneAt);
    }
    const doneAt = new Date();
    expect(answers).toEqual([...Array<null>(8).fill(null), doneAt]);
    tick(MINUTE);
    expect((await save(10)).doneAt).toEqual(doneAt);
    expect((await stored()).completedAt).toEqual(doneAt);
  });

  it("shares one clock between two devices", async () => {
    const { save, stored } = await scene();
    tick(MINUTE);
    await Promise.all([
      save(60, [[0, 60]]),
      save(260, [[200, 260]]),
      save(460, [[400, 460]]),
    ]);
    const parts = (await stored()).watchedRanges as Part[];
    const total = parts.reduce((sum, [from, to]) => sum + to - from, 0);
    expect(total).toBeGreaterThanOrEqual(60);
    expect(total).toBeLessThanOrEqual(120);
  });

  it("may hold the position only, as older apps send it", async () => {
    const { api, videoId, stored } = await scene();
    tick(MINUTE);
    await api.videos.saveProgress({ videoId, positionSec: 90 });
    expect(await stored()).toMatchObject({
      positionSec: 90,
      watchedRanges: null,
    });
  });

  it("never makes an embed count as watched", async () => {
    const { save, stored } = await scene({});
    tick(MINUTE);
    expect((await save(600, [[0, 600]])).doneAt).toBeNull();
    expect((await stored()).watchedRanges).toBeNull();
  });

  it("keeps its time when the class is opened again", async () => {
    const { api, cls, save, stored } = await scene();
    const opened = await stored();
    tick(MINUTE);
    await api.classPage.open({ classId: cls.id });
    expect(await stored()).toEqual({ ...opened, updatedAt: new Date() });
    await save(60, [[0, 60]]);
    const before = await stored();
    tick(MINUTE);
    expect(await api.classPage.open({ classId: cls.id })).toEqual({
      openedAt: opened.createdAt,
    });
    expect(await stored()).toEqual(before);
  });

  it("is refused for a video of another course", async () => {
    const { videoId, room } = await scene();
    const elsewhere = await createOrganization();
    const outsiders = [
      room.outsider,
      await createUser(elsewhere, { role: "INSTRUCTOR" }),
      await createUser(elsewhere, { role: "ADMIN" }),
    ];
    for (const user of outsiders) {
      const { videos } = await as(user);
      await expectDenied(videos.saveProgress({ videoId, positionSec: 5 }));
    }
    expect(await db.videoProgress.count({ where: { videoId } })).toBe(1);
  });
});

describe("the length of a YouTube video", () => {
  it("is learnt from the course's own staff only", async () => {
    const { save, room, videoId, relink } = await scene();
    const length = async () =>
      (await db.video.findUniqueOrThrow({ where: { id: videoId } })).duration;
    const openedBy = async (
      user: typeof room.instructor,
      durationSec: number,
    ) =>
      (await as(user)).videos.saveProgress({
        videoId,
        positionSec: 5,
        durationSec,
      });
    await save(5);
    await openedBy(
      await createUser(room.organization, { role: "INSTRUCTOR" }),
      60,
    );
    expect(await length()).toBeNull();

    await openedBy(room.instructor, 2400);
    await openedBy(room.instructor, 60);
    expect(await length()).toBe(2400);
    await relink("https://youtu.be/bbbbbbbbbbb");
    expect(await length()).toBeNull();
  });
});

describe("a new link in the same class", () => {
  it("forgets the place but not the visit", async () => {
    const { save, stored, relink } = await scene();
    tick(MINUTE);
    await save(300, [[240, 300]]);
    const before = await stored();
    tick(DAY);
    await relink("https://youtu.be/aaaaaaaaaaa");
    expect(await stored()).toEqual({
      ...before,
      positionSec: 0,
      durationSec: null,
      watchedRanges: null,
    });
  });

  it("keeps the place when only the title changes", async () => {
    const { save, stored, relink } = await scene();
    tick(MINUTE);
    await save(300, [[240, 300]]);
    const before = await stored();
    await relink(String(YOUTUBE.videoLink));
    expect(await stored()).toEqual(before);
  });
});
