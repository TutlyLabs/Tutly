import { describe, expect, it } from "vitest";

import type { VideoFields } from "./video";
import { progressOf } from "./progress";
import { abilitiesOf } from "./video";

const NOW = new Date("2026-12-16T12:00:00Z");
const minutes = (count: number) => new Date(NOW.getTime() + count * 60_000);

type Video = VideoFields & { duration: number | null };

const video = (over: Partial<Video> = {}): Video => ({
  videoType: "DRIVE",
  videoLink: "https://drive.google.com/file/d/1AbCdEfGhIjKlMn/view?usp=sharing",
  status: "READY",
  hlsPlaylistUrl: null,
  duration: null,
  ...over,
});
const upload = (over: Partial<Video> = {}) =>
  video({
    videoType: "HLS",
    videoLink: null,
    hlsPlaylistUrl: "https://media.test/a.m3u8",
    duration: 3000,
    ...over,
  });

const YOUTUBE = "dQw4w9WgXcQ";

describe("a player", () => {
  it("offers only what its player can do", () => {
    const none = { resume: false, jumpToChapter: false, length: false };
    // Drive can be loaded at a second, but says nothing.
    expect(abilitiesOf(video())).toEqual({ ...none, jumpToChapter: true });
    expect(abilitiesOf(upload())).toEqual({
      resume: true,
      jumpToChapter: true,
      length: true,
    });
    const youtube = video({
      videoType: "YOUTUBE",
      videoLink: `https://youtu.be/${YOUTUBE}`,
    });
    expect(abilitiesOf(youtube)).toEqual({
      resume: true,
      jumpToChapter: true,
      length: false,
    });
    expect(abilitiesOf({ ...youtube, videoLink: "https://x.test" })).toEqual(
      none,
    );
  });
});

type Row = Parameters<typeof progressOf>[0];

/** An embed that was opened ten hours ago, unless said otherwise. */
const row = (over: Partial<Row> = {}): Row => ({
  ...video(),
  openedAt: minutes(-600),
  lastAt: minutes(-60),
  doneAt: null,
  positionSec: 0,
  durationSec: null,
  watchedRanges: null,
  ...over,
});

describe("progress", () => {
  it("tells nothing about an embed but the visits", () => {
    expect(progressOf(row({ positionSec: 900, doneAt: NOW }))).toEqual({
      openedAt: minutes(-600),
      lastAt: minutes(-60),
      doneAt: NOW,
      doneBy: "STUDENT",
      resumeAtSec: null,
      percent: null,
    });
  });

  it("follows a player that reports its position", () => {
    const at = (positionSec: number) =>
      progressOf(row({ ...upload(), positionSec }));
    expect(at(1500)).toMatchObject({ resumeAtSec: 1500, percent: 50 });
    for (const positionSec of [0, 9, 2995])
      expect(at(positionSec).resumeAtSec).toBeNull();
  });

  it("counts what was seen, not how far someone jumped", () => {
    const seen = (watchedRanges: [number, number][]) =>
      progressOf(
        row({ ...upload(), positionSec: 2900, doneAt: NOW, watchedRanges }),
      );
    expect(seen([[2600, 2900]])).toMatchObject({
      percent: 10,
      doneBy: "STUDENT",
    });
    expect(seen([[0, 2700]])).toMatchObject({ percent: 90, doneBy: "PLAYER" });
  });

  it("takes the length from the player when nobody stored it", () => {
    const youtube = row({
      videoType: "YOUTUBE",
      videoLink: `https://youtu.be/${YOUTUBE}`,
      positionSec: 60,
    });
    expect(progressOf(youtube)).toMatchObject({
      resumeAtSec: 60,
      percent: null,
    });
    expect(progressOf({ ...youtube, durationSec: 600 }).percent).toBe(10);
  });

  it("is empty for a class that was never opened", () => {
    const never = { openedAt: null, lastAt: null, positionSec: null };
    expect(progressOf(row({ ...upload(), ...never })).percent).toBeNull();
  });
});
