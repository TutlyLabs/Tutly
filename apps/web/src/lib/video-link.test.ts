import { expect, it } from "vitest";

import { embeddedVideo, recordingPage } from "./video-link";

it.each([
  ["https://www.youtube.com/watch?v=dQw4w9WgXcQ", "YOUTUBE", "dQw4w9WgXcQ"],
  ["https://youtu.be/dQw4w9WgXcQ?t=4", "YOUTUBE", "dQw4w9WgXcQ"],
  ["https://drive.google.com/file/d/abc-123/view?usp=x", "DRIVE", "abc-123"],
  ["https://example.test/video", "YOUTUBE", undefined],
  ["https://youtu.be/dQw4w9WgXcQ", "HLS", undefined],
  [null, "DRIVE", undefined],
])("%s", (link, type, id) => {
  expect(embeddedVideo(link, type)?.id).toBe(id);
});

it.each([
  ["ZOOM", "https://zoom.us/rec/share/a", "https://zoom.us/rec/share/a"],
  [
    "DRIVE",
    " https://drive.google.com/drive/folders/a ",
    "https://drive.google.com/drive/folders/a",
  ],
  ["ZOOM", "https://zoom.us/j/1", null],
  ["YOUTUBE", "https://youtu.be/dQw4w9WgXcQ", null],
  ["HLS", "https://example.test/a.m3u8", null],
  ["ZOOM", "javascript:alert(1)", null],
  ["ZOOM", null, null],
])("opens %s %s on its own page", (videoType, videoLink, page) => {
  expect(recordingPage({ videoLink, videoType }, "https://zoom.us/j/1")).toBe(
    page,
  );
});
