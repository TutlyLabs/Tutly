import { expect, it } from "vitest";

import { embeddedVideo } from "./video-link";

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
