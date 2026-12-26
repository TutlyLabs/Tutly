import { describe, expect, it } from "vitest";

import { averageMark, orderClasses, workStatus } from "./student-work";

const now = new Date("2026-12-17T14:00:00Z");
const video = {
  videoLink: "x",
  hlsPlaylistUrl: null,
  status: "READY",
  videoType: "DRIVE",
} as const;
const recorded = (id: string, day: string, courseId = "a") => ({
  id,
  title: id,
  courseId,
  classType: "RECORDED" as const,
  startTime: null,
  endTime: null,
  meetingUrl: null,
  createdAt: new Date(`${day}T04:30:00Z`),
  video,
});
const live = (id: string, from: string, to: string) => ({
  ...recorded(id, "2026-12-01"),
  classType: "LIVE" as const,
  startTime: new Date(from),
  endTime: new Date(to),
});

describe("orderClasses", () => {
  it("numbers the past classes of each course by their date", () => {
    const { past } = orderClasses(
      [
        recorded("second", "2026-12-10"),
        recorded("other", "2026-12-11", "b"),
        recorded("first", "2026-12-08"),
      ],
      now,
    );
    expect(past.map(({ id, number }) => [id, number])).toEqual([
      ["other", 1],
      ["second", 2],
      ["first", 1],
    ]);
  });

  it("takes the numbers from the titles when they carry them", () => {
    const { past } = orderClasses(
      [
        recorded("session-51", "2026-12-08"),
        recorded("Doubts", "2026-12-09"),
        recorded("session-52", "2026-12-10"),
        recorded("Arrays", "2026-12-10", "b"),
      ],
      now,
    );
    expect(past.map(({ title, number }) => [title, number])).toEqual([
      ["Arrays", 1],
      ["session-52", 52],
      ["Doubts", null],
      ["session-51", 51],
    ]);
  });

  it("puts a running class on top and keeps coming ones apart", () => {
    const { past, coming } = orderClasses(
      [
        live("tomorrow", "2026-12-18T12:00:00Z", "2026-12-18T13:00:00Z"),
        recorded("today", "2026-12-17"),
        live("running", "2026-12-17T03:00:00Z", "2026-12-17T15:00:00Z"),
      ],
      now,
    );
    expect(past.map((item) => item.id)).toEqual(["running", "today"]);
    expect(past[0]?.live).toBe(true);
    expect(coming.map(({ id, live }) => [id, live])).toEqual([
      ["tomorrow", false],
    ]);
  });

  it("finds an uploaded video next to an empty link", () => {
    const item = recorded("upload", "2026-12-10");
    const uploaded = { ...video, videoLink: "", hlsPlaylistUrl: "x.m3u8" };
    const none = { ...video, videoLink: "" };
    const seen = [uploaded, none].map(
      (video) => orderClasses([{ ...item, video }], now).past[0]?.hasVideo,
    );
    expect(seen).toEqual([true, false]);
    const meeting = { ...item, meetingUrl: video.videoLink };
    expect(orderClasses([meeting], now).past[0]?.hasVideo).toBe(false);
  });
});

const point = (score: number, maxScore: number | null = null) => ({
  category: "OTHER",
  score,
  maxScore,
});

describe("workStatus", () => {
  it.each([
    ["nothing yet", [], { kind: "todo", started: false }],
    [
      "a draft",
      [{ status: "IN_PROGRESS", points: [] }],
      { kind: "todo", started: true },
    ],
    ["handed in", [{ status: "SUBMITTED", points: [] }], { kind: "waiting" }],
    [
      "two marked attempts",
      [
        { status: "SUBMITTED", points: [point(4)] },
        { status: "SUBMITTED", points: [point(7), point(3, 5)] },
      ],
      { kind: "marked", score: 10, maxScore: 15 },
    ],
  ])("knows %s", (_, attempts, expected) => {
    expect(workStatus(attempts)).toEqual(expected);
  });
});

it("averages only marks with a known limit", () => {
  expect(
    averageMark([
      { kind: "marked", score: 8, maxScore: 10 },
      { kind: "marked", score: 15, maxScore: 20 },
      { kind: "marked", score: 40, maxScore: null },
      { kind: "waiting" },
    ]),
  ).toBe(7.8);
  expect(averageMark([{ kind: "waiting" }])).toBeNull();
});
