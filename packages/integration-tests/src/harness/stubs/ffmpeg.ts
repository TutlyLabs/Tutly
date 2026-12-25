import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import type { Rendition } from "../../../../video-worker/src/ffmpeg";

export const RENDITIONS = [
  { name: "480p", height: 480 },
  { name: "720p", height: 720 },
  { name: "1080p", height: 1080 },
] as Rendition[];

/** The fake source is JSON such as `{"duration": 60, "height": 720}`. */
export const probeSource = async (file: string) =>
  JSON.parse(await readFile(file, "utf8")) as {
    duration: number;
    height: number;
  };

export async function transcodeRendition(
  _source: string,
  outDir: string,
  { name }: Rendition,
  _duration: number,
  onProgress: (fraction: number) => Promise<void>,
) {
  await mkdir(path.join(outDir, name), { recursive: true });
  await writeFile(path.join(outDir, name, "index.m3u8"), name);
  await writeFile(path.join(outDir, name, "segment_000.ts"), name);
  await onProgress(1);
}

export const generateThumbnail = (_source: string, file: string) =>
  writeFile(file, "thumbnail");

export const listSegments = (dir: string) => readdir(dir);

export const masterPlaylist = (renditions: Rendition[]) =>
  renditions.map(({ name }) => `${name}/index.m3u8`).join("\n");
