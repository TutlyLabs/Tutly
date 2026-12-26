import { describe, expect, it } from "vitest";

import { withoutDriveJumps } from "./chapters-on-touch";

const withVideo = (resume: boolean, jumpToChapter: boolean) => ({
  title: "Joins",
  video: { id: "video", can: { resume, jumpToChapter, length: true } },
});

describe("withoutDriveJumps", () => {
  it("only names the times of a recording on Drive", () => {
    const details = withVideo(false, true);
    expect(withoutDriveJumps(details)).toEqual(withVideo(false, false));
    expect(details.video.can.jumpToChapter).toBe(true);
  });

  it.each([
    ["an upload or YouTube", withVideo(true, true)],
    ["a video without any jumps", withVideo(false, false)],
  ])("leaves %s as it is", (_, details) => {
    expect(withoutDriveJumps(details)).toBe(details);
  });
});
