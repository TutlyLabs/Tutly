import { describe, expect, it } from "vitest";

import {
  nextNumber,
  readPasted,
  toVideoPart,
  whatIsMissing,
  type ClassDraft,
} from "./class-draft";

const YOUTUBE = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";
const DRIVE = "https://drive.google.com/file/d/1AbCdEfGh/view";
const ZOOM = "https://us06web.zoom.us/j/84622109917?pwd=dHV0bHky.1";

const draft = (text = "", over: Partial<ClassDraft> = {}): ClassDraft => ({
  link: readPasted(text).link,
  recording: null,
  uploadedId: null,
  isLive: false,
  date: "2026-12-24",
  startsAt: "",
  endsAt: "",
  meetingId: "",
  passcode: "",
  chapters: [],
  ...over,
});
const evening = { isLive: true, startsAt: "18:00", endsAt: "19:00" };

describe("what staff paste", () => {
  it("reads ID and passcode from an invitation", () => {
    const text = `Lakshmi Iyer is inviting you to a scheduled Zoom meeting.
      Topic: Forms  Join Zoom Meeting ${ZOOM}
      Meeting ID: 846 2210 9917
      Passcode: tutly22`;
    expect(readPasted(text)).toMatchObject({
      link: { kind: "MEETING", provider: "ZOOM", url: ZOOM },
      meetingId: "846 2210 9917",
      passcode: "tutly22",
    });
  });

  it("does not take the coded part of a link for the passcode", () => {
    expect(readPasted(ZOOM)).toMatchObject({
      meetingId: "846 2210 9917",
      passcode: null,
    });
  });

  it("finds the link in a sentence", () => {
    expect(readPasted(`Watch it here: ${DRIVE}.`).link).toMatchObject({
      kind: "DRIVE",
      url: DRIVE,
    });
    expect(readPasted("no link at all").link).toBeNull();
  });
});

describe("the video of a new class", () => {
  it("can come later", () => {
    expect(toVideoPart(draft())).toMatchObject({
      classType: "RECORDED",
      videoLink: null,
    });
  });

  it.each([
    [YOUTUBE, "YOUTUBE"],
    [DRIVE, "DRIVE"],
    ["https://example.edu/class.mp4", "DRIVE"],
  ])("is a recording: %s", (link, videoType) => {
    expect(toVideoPart(draft(link))).toMatchObject({
      classType: "RECORDED",
      videoLink: link,
      videoType,
      meetingUrl: null,
      startTime: null,
    });
  });

  it("keeps the passcode of a Zoom recording", () => {
    const link = "https://us06web.zoom.us/rec/share/kP2v";
    expect(toVideoPart(draft(link, { passcode: " Rq7!m2 " }))).toMatchObject({
      videoType: "ZOOM",
      videoLink: link,
      meetingPasscode: "Rq7!m2",
    });
  });

  it("is a stream that plays here, or a meeting that opens elsewhere", () => {
    expect(toVideoPart(draft(YOUTUBE, evening))).toMatchObject({
      classType: "LIVE",
      videoType: "YOUTUBE",
      videoLink: YOUTUBE,
      meetingUrl: null,
      startTime: new Date("2026-12-24T18:00").toISOString(),
      endTime: new Date("2026-12-24T19:00").toISOString(),
    });
    const meeting = { ...evening, meetingId: "846 2210 9917", passcode: "x" };
    expect(toVideoPart(draft(ZOOM, meeting))).toMatchObject({
      classType: "LIVE",
      liveProvider: "ZOOM",
      videoLink: null,
      meetingUrl: ZOOM,
      meetingId: "846 2210 9917",
      meetingPasscode: "x",
    });
  });

  it("can follow after a meeting", () => {
    const after = (recording: string, over = {}) =>
      toVideoPart(
        draft(ZOOM, {
          ...evening,
          recording: readPasted(recording).link,
          ...over,
        }),
      );
    expect(after(DRIVE)).toMatchObject({
      classType: "LIVE",
      meetingUrl: ZOOM,
      videoType: "DRIVE",
      videoLink: DRIVE,
    });
    expect(after("", { uploadedId: "v1" })).toMatchObject({
      classType: "LIVE",
      videoType: "HLS",
      videoId: "v1",
    });
  });

  it("is the upload, whatever was pasted before", () => {
    expect(toVideoPart(draft(DRIVE, { uploadedId: "v1" }))).toMatchObject({
      videoType: "HLS",
      videoId: "v1",
      videoLink: null,
    });
  });
});

describe("what is missing", () => {
  it.each([
    [draft(), null],
    [draft(DRIVE), null],
    [draft("", { date: "" }), "Choose a date"],
    [draft(ZOOM, { isLive: true }), "Say when it starts and ends"],
    [
      draft(ZOOM, { ...evening, endsAt: "17:00" }),
      "The end must be after the start",
    ],
    [
      draft(ZOOM, { ...evening, recording: readPasted(ZOOM).link }),
      "This is a link to join, not a recording",
    ],
    [
      draft("https://www.youtube.com/playlist?list=PL1"),
      "This is a playlist. Paste the link of one video",
    ],
  ])("%#", (value, expected) => {
    expect(whatIsMissing(value)).toBe(expected);
  });
});

it("counts on from the highest number", () => {
  expect(nextNumber([{ number: 52 }, { number: null }, { number: 9 }])).toBe(
    53,
  );
  expect(nextNumber([])).toBe(1);
});
