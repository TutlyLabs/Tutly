import { describe, expect, it } from "vitest";

import type { ClassTimes } from "./stage";
import type { VideoFields } from "./video";
import { recordOf } from "./record";
import { endOf, stageOf } from "./stage";
import { playbackOf } from "./video";

const NOW = new Date("2026-12-16T12:00:00Z");
const minutes = (count: number) => new Date(NOW.getTime() + count * 60_000);

const video = (over: Partial<VideoFields> = {}): VideoFields => ({
  videoType: "DRIVE",
  videoLink: "https://drive.google.com/file/d/1AbCdEfGhIjKlMn/view?usp=sharing",
  status: "READY",
  hlsPlaylistUrl: null,
  ...over,
});
const upload = (over: Partial<VideoFields> = {}) =>
  video({
    videoType: "HLS",
    videoLink: null,
    hlsPlaylistUrl: "https://media.test/a.m3u8",
    ...over,
  });
const noVideo = video({ videoLink: null });

describe("a video", () => {
  const YOUTUBE = "dQw4w9WgXcQ";
  const DRIVE = "1AbCdEfGhIjKlMn";

  it.each([
    ["YOUTUBE", `https://www.youtube.com/watch?v=${YOUTUBE}&t=10s`, YOUTUBE],
    ["YOUTUBE", `https://www.youtube.com/watch?list=x&v=${YOUTUBE}`, YOUTUBE],
    ["YOUTUBE", `youtu.be/${YOUTUBE}`, YOUTUBE],
    ["YOUTUBE", `https://www.youtube.com/live/${YOUTUBE}?si=1`, YOUTUBE],
    ["YOUTUBE", `https://www.youtube.com/embed/${YOUTUBE}`, YOUTUBE],
    ["DRIVE", `https://drive.google.com/file/d/${DRIVE}/view`, DRIVE],
    ["DRIVE", `https://drive.google.com/open?id=${DRIVE}`, DRIVE],
    ["DRIVE", `https://drive.google.com/uc?export=view&id=${DRIVE}`, DRIVE],
  ] as const)("%s finds the id in %s", (videoType, videoLink, embedId) => {
    expect(playbackOf(video({ videoType, videoLink }))?.embedId).toBe(embedId);
  });

  it("opens links it cannot embed in a new tab", () => {
    const videoLink = "https://zoom.us/rec/share/abc";
    expect(playbackOf(video({ videoType: "ZOOM", videoLink }))).toEqual({
      src: null,
      embedId: null,
      openUrl: videoLink,
    });
  });

  it.each(["https://zoom.us/j/123?pwd=x", "https://meet.google.com/abc"])(
    "does not take the meeting link %s for a recording",
    (videoLink) => {
      expect(playbackOf(video({ videoType: "ZOOM", videoLink }))).toBeNull();
    },
  );

  it.each([null, "", "  ", "recording", "javascript:alert(1)"])(
    "shows nothing for %j",
    (videoLink) => {
      expect(playbackOf(video({ videoLink }))).toBeNull();
    },
  );
});

describe("the stage of a class", () => {
  const live = (over: Partial<ClassTimes> = {}): ClassTimes => ({
    type: "LIVE",
    startTime: minutes(-30),
    endTime: minutes(30),
    ...over,
  });

  it.each([
    ["before it starts", live({ startTime: minutes(5) }), "UPCOMING"],
    ["during it", live(), "LIVE"],
    ["after it", live({ endTime: minutes(-1) }), "ENDED_WITHOUT_RECORDING"],
    ["without an end, for two hours", live({ endTime: null }), "LIVE"],
    [
      "without an end, after that",
      live({ startTime: minutes(-121), endTime: null }),
      "ENDED_WITHOUT_RECORDING",
    ],
    ["with an end before its start", live({ endTime: minutes(-60) }), "LIVE"],
    ["without times", live({ startTime: null, endTime: null }), "NO_VIDEO"],
  ] as const)("live, %s", (_, cls, expected) => {
    expect(stageOf(cls, noVideo, NOW)).toBe(expected);
  });

  it("shows the recording of a live class once it has ended", () => {
    const ended = live({ endTime: minutes(-1) });
    expect(stageOf(ended, video(), NOW)).toBe("RECORDING");
    expect(stageOf(ended, upload({ status: "PROCESSING" }), NOW)).toBe(
      "PROCESSING",
    );
    expect(stageOf(live(), video(), NOW)).toBe("LIVE");
  });

  it.each([
    [video(), "RECORDING"],
    [noVideo, "NO_VIDEO"],
    [upload(), "RECORDING"],
    [upload({ status: "UPLOADING", hlsPlaylistUrl: null }), "PROCESSING"],
    [upload({ hlsPlaylistUrl: null }), "PROCESSING"],
    [upload({ status: "FAILED", hlsPlaylistUrl: null }), "FAILED"],
  ] as const)("recorded %#", (recording, expected) => {
    const cls = live({ type: "RECORDED", startTime: null, endTime: null });
    expect(stageOf(cls, recording, NOW)).toBe(expected);
  });

  it("assumes two hours when the end is missing", () => {
    expect(endOf(live({ endTime: null }))).toEqual(minutes(90));
    expect(endOf(live({ startTime: null }))).toBeNull();
  });
});

describe("my record of a class", () => {
  const nothing = {
    openedAt: null,
    doneAt: null,
    attended: null,
    isMarked: false,
  };

  it.each([
    ["NONE", {}],
    ["MISSED", { isMarked: true }],
    ["MISSED", { isMarked: true, attended: false }],
    ["OPENED", { isMarked: true, attended: false, openedAt: NOW }],
    ["ATTENDED", { isMarked: true, attended: true, openedAt: NOW }],
    ["DONE", { isMarked: true, attended: true, openedAt: NOW, doneAt: NOW }],
  ])("is %s", (expected, over) => {
    expect(recordOf({ ...nothing, ...over })).toBe(expected);
  });
});
