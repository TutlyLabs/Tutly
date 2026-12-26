import type { Job } from "bullmq";
import { processVideoJob } from "@video-worker/job";
import { dropOldUploads } from "@video-worker/watchdog";
import { beforeEach, describe, expect, it } from "vitest";

import { db } from "@tutly/db";

import type { Classroom, TestUser } from "./harness/factories";
import type { Api } from "./harness/session";
import { expectDenied, expectError } from "./harness/expect";
import { createClassroom, createCourse } from "./harness/factories";
import { storedObjects, uploadTo } from "./harness/object-store";
import { fakeService, SERVICE_SECRET, VIDEO_WORKER } from "./harness/services";
import { as } from "./harness/session";
import { cuts } from "./harness/stubs/ffmpeg";

type Fake = Partial<
  Record<"width" | "height" | "rotation" | "longest", number>
>;

let room: Classroom;
let instructor: Api;

beforeEach(async () => {
  room = await createClassroom();
  instructor = await as(room.instructor);
});

const findVideo = (id: string) =>
  db.video.findUniqueOrThrow({ where: { id }, include: { class: true } });

const upload = async (source: object = { duration: 90, height: 720 }) => {
  const request = await instructor.videos.requestUpload({
    fileName: "Class 1.MP4",
    fileSize: 1024,
    mimeType: "video/mp4",
  });
  expect(await uploadTo(request.uploadUrl, JSON.stringify(source))).toBe(200);
  return request;
};

const addToCourse = (videoId: string) =>
  instructor.classes.createClass({
    courseId: room.course.id,
    classTitle: "Recorded class",
    videoLink: null,
    videoType: "HLS",
    videoId,
  });

const notificationsFor = (user: TestUser) =>
  db.notification.findMany({ where: { intendedForId: user.id } });

describe("uploading a class video", () => {
  it("is only offered while the video worker is there", async () => {
    fakeService(VIDEO_WORKER, () => new Response("ok"));
    expect(await instructor.videos.canUpload()).toEqual({ isReady: true });
    fakeService(VIDEO_WORKER, () => new Response("down", { status: 503 }));
    expect(await instructor.videos.canUpload()).toEqual({ isReady: false });
    await expectDenied((await as(room.student)).videos.canUpload());
  });

  it("stores the file and hands it to the video worker", async () => {
    const calls = fakeService(VIDEO_WORKER);
    const { videoId, rawObjectKey } = await upload();
    expect(await findVideo(videoId)).toMatchObject({
      status: "UPLOADING",
      videoType: "HLS",
      rawObjectKey,
      uploadedById: room.instructor.id,
    });
    expect(storedObjects.has(rawObjectKey)).toBe(true);

    await instructor.videos.uploadComplete({ videoId });
    expect(await findVideo(videoId)).toMatchObject({ status: "PROCESSING" });
    expect(calls).toHaveLength(1);
    expect(calls[0]?.headers.get("x-worker-secret")).toBe(SERVICE_SECRET);
    expect(await calls[0]?.json()).toEqual({ videoId, rawObjectKey });
  });

  it("can belong to classes of two batches before it has arrived", async () => {
    const calls = fakeService(VIDEO_WORKER);
    const batch = await createCourse(room.instructor);
    const { videoId } = await upload();
    const first = await addToCourse(videoId);
    const second = await instructor.classes.createClass({
      courseId: batch.id,
      classTitle: "Recorded class",
      videoLink: null,
      videoType: "HLS",
      videoId,
    });
    await instructor.videos.uploadComplete({ videoId });
    expect(calls).toHaveLength(1);
    const { status, class: classes } = await findVideo(videoId);
    expect(status).toBe("PROCESSING");
    expect(classes.map(({ id }) => id).sort()).toEqual(
      [first.id, second.id].sort(),
    );
    // The form was left, but the class needs the video now.
    await expect(instructor.videos.abandon({ videoId })).rejects.toThrow();
  });

  it("is refused before a file has arrived", async () => {
    const calls = fakeService(VIDEO_WORKER);
    const { videoId, uploadUrl } = await instructor.videos.requestUpload({
      fileName: "class.mp4",
      fileSize: 1024,
      mimeType: "video/mp4",
    });
    const complete = () => instructor.videos.uploadComplete({ videoId });
    await expectError(complete(), "BAD_REQUEST");
    await uploadTo(uploadUrl, "");
    await expectError(complete(), "BAD_REQUEST");
    expect(await findVideo(videoId)).toMatchObject({ status: "UPLOADING" });
    expect(calls).toHaveLength(0);
  });

  it("is refused for files that are not videos", async () => {
    await expectError(
      instructor.videos.requestUpload({
        fileName: "notes.pdf",
        fileSize: 1024,
        mimeType: "application/pdf",
      }),
      "BAD_REQUEST",
    );
  });

  it("can be retried after the worker was unavailable", async () => {
    fakeService(VIDEO_WORKER, () => new Response("down", { status: 503 }));
    const { videoId } = await upload();
    await expect(
      instructor.videos.uploadComplete({ videoId }),
    ).rejects.toThrow();
    const failed = await findVideo(videoId);
    expect(failed.status).toBe("FAILED");
    expect(failed.errorMessage).toBeTruthy();

    const calls = fakeService(VIDEO_WORKER);
    await instructor.videos.retry({ videoId });
    expect(await findVideo(videoId)).toMatchObject({
      status: "PROCESSING",
      errorMessage: null,
    });
    expect(calls).toHaveLength(1);
  });

  it("can be abandoned until the video is used in a class", async () => {
    const abandoned = await upload();
    await expectDenied(
      (await as(room.mentor)).videos.abandon({ videoId: abandoned.videoId }),
    );
    await instructor.videos.abandon({ videoId: abandoned.videoId });
    expect(await db.video.count({ where: { id: abandoned.videoId } })).toBe(0);
    expect(storedObjects.has(abandoned.rawObjectKey)).toBe(false);

    const used = await upload();
    await addToCourse(used.videoId);
    await expectError(
      instructor.videos.abandon({ videoId: used.videoId }),
      "PRECONDITION_FAILED",
    );
  });
});

describe("processing a class video", () => {
  it.each([
    ["repackages what plays everywhere", { height: 720 }, "COPY 1280x720"],
    [
      "encodes a phone video that was filmed upright",
      { width: 1080, height: 1920, rotation: 90 },
      "ENCODE 720x1280",
    ],
    [
      "encodes once more when the file can hardly be cut",
      { longest: 90 },
      "ENCODE 1280x720",
    ],
  ])("%s", async (_name, { longest = 6, ...source }: Fake, how) => {
    cuts.longest = longest;
    try {
      const job = await upload(source);
      await processVideoJob(job);
      const playlist = storedObjects.get(
        `videos/hls/${job.videoId}/video/index.m3u8`,
      );
      expect(playlist?.toString()).toContain(how);
      expect(await findVideo(job.videoId)).toMatchObject({ status: "READY" });
    } finally {
      cuts.longest = 6;
    }
  });

  it("tries again before it says that something failed", async () => {
    const { videoId, rawObjectKey } = await upload();
    const body = storedObjects.get(rawObjectKey)!;
    storedObjects.delete(rawObjectKey);
    const attempt = (attemptsMade: number) =>
      processVideoJob({ videoId, rawObjectKey }, {
        attemptsMade,
        opts: { attempts: 2 },
        updateProgress: () => Promise.resolve(),
      } as unknown as Job);
    await expect(attempt(0)).rejects.toThrow();
    expect((await findVideo(videoId)).status).not.toBe("FAILED");
    expect(await notificationsFor(room.instructor)).toHaveLength(0);

    storedObjects.set(rawObjectKey, body);
    await attempt(1);
    expect((await findVideo(videoId)).status).toBe("READY");
  });

  it("publishes it, tells the uploader and removes the original", async () => {
    const job = await upload({ duration: 90, height: 720 });
    const { videoId, rawObjectKey } = job;
    await addToCourse(videoId);
    await processVideoJob({ videoId, rawObjectKey });

    const video = await findVideo(videoId);
    expect(video).toMatchObject({
      status: "READY",
      progress: 100,
      duration: 90,
      errorMessage: null,
      hlsPlaylistUrl: `https://media.example.test/videos/hls/${videoId}/master.m3u8`,
      videoLink: video.hlsPlaylistUrl,
    });
    const published = [...storedObjects.keys()]
      .filter((key) => key.startsWith(`videos/hls/${videoId}/`))
      .map((key) => key.replace(`videos/hls/${videoId}/`, ""))
      .sort();
    expect(published).toEqual([
      "master.m3u8",
      "thumbnail.jpg",
      "video/index.m3u8",
      "video/seg00000.ts",
    ]);
    expect(storedObjects.has(rawObjectKey)).toBe(false);
    expect(video.rawObjectKey).toBeNull();

    const [notification] = await notificationsFor(room.instructor);
    expect(notification?.message).toContain("Recorded class");
    expect(notification?.causedObjects).toMatchObject({
      videoId,
      outcome: "READY",
    });
  });

  it("reports a file that cannot be read, and keeps it for a while", async () => {
    const { videoId, rawObjectKey, uploadUrl } = await upload();
    await uploadTo(uploadUrl, "not a video");
    await expect(processVideoJob({ videoId, rawObjectKey })).rejects.toThrow();
    expect(storedObjects.has(rawObjectKey)).toBe(true);
    await dropOldUploads();
    expect(storedObjects.has(rawObjectKey)).toBe(true);
    await dropOldUploads(new Date(Date.now() + 8 * 86_400_000));
    expect(storedObjects.has(rawObjectKey)).toBe(false);
    expect((await findVideo(videoId)).rawObjectKey).toBeNull();

    const video = await findVideo(videoId);
    expect(video.status).toBe("FAILED");
    expect(video.errorMessage).toBeTruthy();
    expect(video.hlsPlaylistUrl).toBeNull();
    expect(await notificationsFor(room.instructor)).toMatchObject([
      { causedObjects: { videoId, outcome: "FAILED" } },
    ]);
  });

  it("is visible to the people of the course", async () => {
    const { videoId, rawObjectKey } = await upload();
    const status = async (user: TestUser) =>
      (await as(user)).videos.getStatus({ videoId });
    await expectDenied(status(room.student));

    await addToCourse(videoId);
    await processVideoJob({ videoId, rawObjectKey });
    expect(await status(room.student)).toMatchObject({ status: "READY" });
    expect(await status(room.student)).not.toHaveProperty("uploadedById");
    await expectDenied(status(room.outsider));
    await expectDenied((await as(room.student)).videos.listRuns());
  });
});
