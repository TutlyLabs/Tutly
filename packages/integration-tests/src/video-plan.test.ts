import type { Source } from "@video-worker/plan";
import { masterPlaylist } from "@video-worker/convert";
import { planFor } from "@video-worker/plan";
import { describe, expect, it } from "vitest";

const recording: Source = {
  duration: 3600,
  size: 270_000_000,
  width: 1280,
  height: 720,
  videoCodec: "h264",
  profile: "High",
  pixelFormat: "yuv420p",
  rotation: 0,
  isInterlaced: false,
  audioCodec: "aac",
};

describe("what happens to an uploaded class", () => {
  it("is repackaged as it is when it comes from a meeting", () => {
    expect(planFor(recording)).toEqual({
      video: "COPY",
      audio: "COPY",
      width: 1280,
      height: 720,
      because: null,
    });
    expect(planFor({ ...recording, width: 1920, height: 1080 }).video).toBe(
      "COPY",
    );
  });

  it("only gets new sound when only the sound is a problem", () => {
    expect(planFor({ ...recording, audioCodec: "opus" })).toMatchObject({
      video: "COPY",
      audio: "ENCODE",
    });
    expect(planFor({ ...recording, audioCodec: null }).audio).toBe("NONE");
  });

  it.each<[Partial<Source>, string, [number, number]]>([
    [{ videoCodec: "hevc" }, "the video is hevc", [1280, 720]],
    [{ pixelFormat: "yuv420p10le" }, "its colours are", [1280, 720]],
    [{ rotation: -90, width: 1080, height: 1920 }, "upright", [720, 1280]],
    [{ isInterlaced: true }, "interlaced", [1280, 720]],
    [{ width: 3840, height: 2160 }, "it is 3840x2160", [1280, 720]],
    [{ size: 7_600_000_000 }, "it needs 16.9 Mbps", [1280, 720]],
    // Never larger than before, and never an odd number.
    [{ videoCodec: "vp9", width: 641, height: 361 }, "vp9", [640, 360]],
  ])("is encoded once when it has to be: %o", (change, because, size) => {
    const plan = planFor({ ...recording, ...change });
    expect(plan.video).toBe("ENCODE");
    expect(plan.because).toContain(because);
    expect([plan.width, plan.height]).toEqual(size);
  });

  it("stands behind a master playlist with its real numbers", () => {
    const parts = { files: [], size: 270_000_000, longest: 6 };
    const cost = { cpuSec: 0, memoryMb: 0 };
    const plan = planFor(recording);
    expect(masterPlaylist({ plan, parts, cost }, 3600)).toContain(
      'BANDWIDTH=780000,RESOLUTION=1280x720,NAME="720p"\nvideo/index.m3u8',
    );
  });
});
