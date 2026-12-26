import { describe, expect, it } from "vitest";

import { driveEmbed, isSameVideo, recogniseLink } from "./video-link";

const ID = "dQw4w9WgXcQ";
const FILE = "1AbCdEfGhIjKlMnOpQr";

describe("a pasted link", () => {
  it.each([
    `https://www.youtube.com/watch?v=${ID}`,
    `https://www.youtube.com/watch?list=PL1&v=${ID}`,
    `  youtu.be/${ID}  `,
    `https://m.youtube.com/watch?v=${ID}&feature=share`,
    `https://www.youtube.com/shorts/${ID}`,
    `<iframe width="560" src="https://www.youtube.com/embed/${ID}?si=1&amp;start=0" allow="x"></iframe>`,
  ])("is a YouTube video: %s", (link) => {
    expect(recogniseLink(link)).toEqual({
      kind: "YOUTUBE",
      id: ID,
      url: `https://www.youtube.com/watch?v=${ID}`,
      isLive: false,
      startSec: 0,
    });
  });

  it("is a live stream, which keeps its id as a recording", () => {
    expect(
      recogniseLink(`https://www.youtube.com/live/${ID}?si=x`),
    ).toMatchObject({ kind: "YOUTUBE", id: ID, isLive: true });
  });

  it.each([
    ["t=90", 90],
    ["t=1m30s", 90],
    ["t=1h2m", 3720],
    ["start=12", 12],
    ["t=soon", 0],
  ])("starts at %s", (query, startSec) => {
    expect(recogniseLink(`https://youtu.be/${ID}?${query}`)).toMatchObject({
      startSec,
    });
  });

  it.each([
    [`https://drive.google.com/file/d/${FILE}/view?usp=sharing`, null],
    [`https://drive.google.com/file/u/1/d/${FILE}/edit`, null],
    [`https://drive.google.com/open?id=${FILE}`, null],
    [`https://drive.google.com/uc?export=view&id=${FILE}`, null],
    [`https://docs.google.com/file/d/${FILE}/preview`, null],
    [`https://drive.google.com/file/d/${FILE}/view?resourcekey=0-ab`, "0-ab"],
  ])("is a file in Drive: %s", (link, resourceKey) => {
    expect(recogniseLink(link)).toMatchObject({
      kind: "DRIVE",
      id: FILE,
      resourceKey,
    });
  });

  it.each([
    ["https://us02web.zoom.us/rec/share/abc.def?pwd=x", "ZOOM_RECORDING"],
    ["https://college.zoom.us/rec/play/abc", "ZOOM_RECORDING"],
    ["https://www.youtube.com/playlist?list=PL1", "NOT_A_VIDEO"],
    [`https://drive.google.com/drive/folders/${FILE}`, "NOT_A_VIDEO"],
    [`https://docs.google.com/document/d/${FILE}/edit`, "OTHER"],
    ["https://www.youtube.com/@college", "OTHER"],
    ["https://example.edu/class.mp4", "OTHER"],
    ["https://notzoom.us.example.com/rec/share/abc", "OTHER"],
  ])("%s is %s", (link, kind) => {
    expect(recogniseLink(link)?.kind).toBe(kind);
  });

  it.each([
    ["https://us02web.zoom.us/j/84211903327?pwd=x", "ZOOM", "84211903327"],
    ["https://zoom.us/my/lakshmi", "ZOOM", null],
    ["https://meet.google.com/abc-defg-hij", "GOOGLE_MEET", "abc-defg-hij"],
  ])("is a meeting: %s", (link, provider, meetingId) => {
    expect(recogniseLink(link)).toMatchObject({
      kind: "MEETING",
      provider,
      meetingId,
    });
  });

  it.each([
    null,
    "",
    "  ",
    "recording",
    "two words.com",
    "javascript:alert(1)",
  ])("is nothing: %j", (text) => {
    expect(recogniseLink(text)).toBeNull();
  });
});

it.each([
  [`https://youtu.be/${ID}?t=5`, `https://www.youtube.com/watch?v=${ID}`, true],
  [
    `https://drive.google.com/file/d/${FILE}/view?usp=sharing`,
    `https://drive.google.com/open?id=${FILE}`,
    true,
  ],
  [`https://youtu.be/${ID}`, `https://youtu.be/${ID.slice(1)}x`, false],
  [`https://youtu.be/${ID}`, null, false],
  [null, "", true],
  ["https://zoom.us/rec/share/a", "https://zoom.us/rec/share/b", false],
])("knows whether two links are one video: %s, %s", (a, b, expected) => {
  expect(isSameVideo(a, b)).toBe(expected);
});

it("starts Drive's player at a second and keeps the key of an old file", () => {
  const file = { id: FILE, resourceKey: null };
  const base = `https://drive.google.com/file/d/${FILE}/preview`;
  expect(driveEmbed(file)).toBe(base);
  expect(driveEmbed(file, 75.9)).toBe(`${base}?t=75`);
  expect(driveEmbed({ ...file, resourceKey: "0-ab" }, 5)).toBe(
    `${base}?resourcekey=0-ab&t=5`,
  );
});
