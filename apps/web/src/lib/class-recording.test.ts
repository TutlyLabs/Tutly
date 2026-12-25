import { describe, expect, it } from "vitest";

import {
  canPlayLink,
  recordingInput,
  storedRecording,
  takesRecording,
  toInstant,
} from "./class-recording";

const MEETING = "https://zoom.us/j/84211903327?pwd=mern4";
const DRIVE = "https://drive.google.com/file/d/1AbC/view";

describe("storedRecording", () => {
  it("does not take the meeting link of an older live class for a recording", () => {
    const video = { videoType: "ZOOM", videoLink: ` ${MEETING} ` } as const;
    expect(storedRecording(video, MEETING)).toEqual({
      source: "DRIVE",
      link: "",
    });
  });

  it.each([
    ["a link", { videoType: "DRIVE", videoLink: DRIVE }, "DRIVE", DRIVE],
    ["an upload", { videoType: "HLS", videoLink: "x.m3u8" }, "HLS", ""],
    ["no link", { videoType: "YOUTUBE", videoLink: null }, "DRIVE", ""],
    [
      "another Zoom link",
      { videoType: "ZOOM", videoLink: "https://zoom.us/rec/share/a" },
      "ZOOM",
      "https://zoom.us/rec/share/a",
    ],
  ] as const)("starts with %s", (_, video, source, link) => {
    expect(storedRecording(video, MEETING)).toEqual({ source, link });
  });
});

describe("takesRecording", () => {
  const now = new Date("2026-12-17T14:00:00Z");
  const at = (minutes: number) =>
    new Date(now.getTime() + minutes * 60_000).toISOString();

  it("starts with the class", () => {
    const hasRecording = false;
    expect(takesRecording({ startTime: at(1), hasRecording }, now)).toBe(false);
    expect(takesRecording({ startTime: at(0), hasRecording }, now)).toBe(true);
    expect(takesRecording({ startTime: at(-90), hasRecording }, now)).toBe(
      true,
    );
    expect(takesRecording({ startTime: "", hasRecording }, now)).toBe(false);
  });

  it("never hides a recording that is there", () => {
    expect(takesRecording({ startTime: at(60), hasRecording: true }, now)).toBe(
      true,
    );
  });
});

describe("recordingInput", () => {
  const live = {
    isLive: true,
    link: "",
    uploadedId: null,
    hasUpload: false,
  } as const;

  it("saves a live class without a recording", () => {
    const none = { videoType: "DRIVE", videoLink: null };
    expect(recordingInput({ ...live, source: "DRIVE" })).toEqual(none);
    expect(recordingInput({ ...live, source: "HLS" })).toEqual(none);
  });

  it("saves a link", () => {
    expect(
      recordingInput({ ...live, source: "DRIVE", link: ` ${DRIVE} ` }),
    ).toEqual({ videoType: "DRIVE", videoLink: DRIVE });
  });

  it("saves a new upload and keeps an older one", () => {
    expect(
      recordingInput({ ...live, source: "HLS", uploadedId: "video-2" }),
    ).toEqual({ videoType: "HLS", videoLink: null, videoId: "video-2" });
    expect(recordingInput({ ...live, source: "HLS", hasUpload: true })).toEqual(
      { videoType: "HLS", videoLink: null, videoId: undefined },
    );
  });
});

describe("canPlayLink", () => {
  it.each([
    ["DRIVE", DRIVE, true],
    ["YOUTUBE", "https://youtu.be/aqz-KE-bpKQ", true],
    ["YOUTUBE", DRIVE, false],
    ["DRIVE", MEETING, false],
    ["ZOOM", "https://zoom.us/rec/share/a", false],
  ] as const)("%s %s", (source, link, playable) => {
    expect(canPlayLink(source, link)).toBe(playable);
  });
});

it("turns a local time into one moment for every reader", () => {
  const sent = toInstant("2026-12-25T18:30");
  expect(sent).toMatch(/Z$/);
  expect(new Date(sent)).toEqual(new Date(2026, 11, 25, 18, 30));
});
