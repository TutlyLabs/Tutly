import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@tutly/db";

import type { TestUser } from "./harness/factories";
import {
  addClass,
  addLive,
  ago,
  attend,
  createRoom,
  DAY,
  DRIVE,
  MINUTE,
  NOW,
} from "./harness/course";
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

describe("the class page", () => {
  it("turns a live class into its recording", async () => {
    const room = await createRoom();
    const api = await as(room.student);
    const live = await addLive(room.course, ago(10 * MINUTE), {
      meetingPasscode: "42",
    });
    const other = await addClass(room.course, ago(DAY));
    const get = () => api.classPage.get({ classId: live.id });

    expect(await get()).toMatchObject({
      stage: "LIVE",
      meeting: { url: "https://meet.test/room", passcode: "42" },
      video: null,
    });
    expect(await api.classPage.get({ classId: other.id })).toMatchObject({
      liveNow: { id: live.id },
      next: { id: live.id },
      place: { number: 1, total: 2, folder: null },
    });

    tick(2 * 60 * MINUTE);
    expect(await get()).toMatchObject({
      stage: "ENDED_WITHOUT_RECORDING",
      meeting: null,
      video: null,
      previous: { id: other.id },
    });
    await db.video.update({
      where: { id: live.videoId },
      data: { videoLink: DRIVE },
    });
    expect(await get()).toMatchObject({
      stage: "RECORDING",
      video: {
        type: "DRIVE",
        embedId: "1AbCdEfGhIjKlMn",
        can: { resume: false, jumpToChapter: false, length: false },
      },
    });
  });

  it("shows my own attendance", async () => {
    const room = await createRoom();
    const cls = await addClass(room.course, ago(DAY));
    const page = async (user: TestUser) =>
      (await as(user)).classPage.get({ classId: cls.id });
    expect(await page(room.student)).toMatchObject({
      attendance: { state: "NOT_MARKED" },
      record: "NONE",
    });
    await attend(room.student, cls);
    expect(await page(room.student)).toMatchObject({
      attendance: { state: "PRESENT" },
      record: "ATTENDED",
    });
    expect(await page(room.classmate)).toMatchObject({
      attendance: { state: "ABSENT" },
      record: "MISSED",
    });
  });

  it("resumes an upload and never an embed", async () => {
    const { course, student } = await createRoom();
    const embed = await addClass(course, ago(2 * DAY));
    const upload = await addClass(
      course,
      ago(DAY),
      {},
      {
        videoType: "HLS",
        videoLink: null,
        hlsPlaylistUrl: "https://media.test/a.m3u8",
        duration: 600,
      },
    );
    for (const { videoId } of [embed, upload])
      await db.videoProgress.create({
        data: { userId: student.id, videoId, positionSec: 90 },
      });
    const api = await as(student);
    const progress = async (classId: string) =>
      (await api.classPage.get({ classId })).progress;
    expect(await progress(embed.id)).toMatchObject({
      resumeAtSec: null,
      percent: null,
    });
    expect(await progress(upload.id)).toMatchObject({
      resumeAtSec: 90,
      percent: 15,
    });
  });

  it("keeps notes and bookmarks to their owner", async () => {
    const room = await createRoom();
    const cls = await addClass(room.course, ago(DAY));
    const api = await as(room.student);
    await api.notes.updateNote({
      category: "CLASS",
      objectId: cls.id,
      description: "Keys must be stable",
      tags: ["react"],
    });
    await api.bookmarks.toggleBookmark({ category: "CLASS", objectId: cls.id });
    expect(await api.classPage.get({ classId: cls.id })).toMatchObject({
      note: { text: "Keys must be stable", json: null, tags: ["react"] },
      isBookmarked: true,
    });
    const other = await as(room.classmate);
    expect(await other.classPage.get({ classId: cls.id })).toMatchObject({
      note: null,
      isBookmarked: false,
    });
  });

  it("is closed to people outside the course", async () => {
    const room = await createRoom();
    const { id: classId } = await addClass(room.course, ago(DAY));
    const elsewhere = await createOrganization();
    const outsiders = [
      room.outsider,
      await createUser(room.organization, { role: "MENTOR" }),
      await createUser(elsewhere),
      await createUser(elsewhere, { role: "INSTRUCTOR" }),
      await createUser(elsewhere, { role: "ADMIN" }),
    ];
    for (const user of outsiders)
      await expectDenied((await as(user)).classPage.get({ classId }));
    for (const user of [room.student, room.mentor, room.instructor])
      expect((await (await as(user)).classPage.get({ classId })).id).toBe(
        classId,
      );
  });
});
