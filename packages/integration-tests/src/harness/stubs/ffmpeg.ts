import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

import type * as Real from "../../../../video-worker/src/ffmpeg";
import type { Source } from "../../../../video-worker/src/plan";

const RECORDING: Source = {
  duration: 60,
  size: 5_000_000,
  width: 1280,
  height: 720,
  videoCodec: "h264",
  profile: "Main",
  pixelFormat: "yuv420p",
  rotation: 0,
  isInterlaced: false,
  audioCodec: "aac",
};

/** Set it to see what happens when a file can hardly be cut. */
export const cuts = { longest: 6 };

/** The fake recording is JSON such as `{"duration": 60, "height": 720}`. */
export const probeSource: typeof Real.probeSource = async (file) => ({
  ...RECORDING,
  ...(JSON.parse(await readFile(file, "utf8")) as Partial<Source>),
});

export const toHls: typeof Real.toHls = async (
  { outDir, plan },
  onProgress,
) => {
  await rm(outDir, { recursive: true, force: true });
  await mkdir(outDir, { recursive: true });
  const how = `${plan.video} ${plan.width}x${plan.height}`;
  await writeFile(path.join(outDir, "index.m3u8"), how);
  await writeFile(path.join(outDir, "seg00000.ts"), how);
  onProgress?.(1);
  return { cpuSec: 1, memoryMb: 1 };
};

export const readParts: typeof Real.readParts = async (outDir) => {
  const isCopy = (
    await readFile(path.join(outDir, "index.m3u8"), "utf8")
  ).startsWith("COPY");
  return {
    files: await readdir(outDir),
    size: 1_000_000,
    longest: isCopy ? cuts.longest : 6,
  };
};

export const generateThumbnail: typeof Real.generateThumbnail = (_, file) =>
  writeFile(file, "thumbnail");
