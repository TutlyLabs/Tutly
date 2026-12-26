import { spawn } from "node:child_process";
import { mkdir, readdir, readFile, rm, stat } from "node:fs/promises";
import { constants, setPriority } from "node:os";
import path from "node:path";
import ffmpeg from "fluent-ffmpeg";

import type { Plan, Source } from "./plan.js";
import { logger } from "./logger.js";

const { FFMPEG_PATH, FFPROBE_PATH } = process.env;
if (FFPROBE_PATH) ffmpeg.setFfprobePath(FFPROBE_PATH);

/** Everything else on the server goes first. */
const THREADS = process.env.ENCODE_THREADS ?? "1";
const SEGMENT_SEC = 6;
const LAST_WORDS = 600;
/** What ffmpeg calls KiB are bytes on a Mac. */
const TO_MB = process.platform === "darwin" ? 1024 ** 2 : 1024;

export async function probeSource(filePath: string): Promise<Source> {
  const data = await new Promise<ffmpeg.FfprobeData>((resolve, reject) => {
    ffmpeg.ffprobe(filePath, (error: unknown, found) => {
      if (error) reject(error instanceof Error ? error : new Error("ffprobe"));
      else resolve(found);
    });
  });
  const { duration } = data.format;
  // A cover picture in the file is a "video" as well.
  const video = data.streams.find(
    ({ codec_type, disposition }) =>
      codec_type === "video" && !disposition?.attached_pic,
  );
  const audio = data.streams.find(({ codec_type }) => codec_type === "audio");
  if (!duration || !video?.width || !video.height || !video.codec_name)
    throw new Error("There is no video in this file");

  const tags = video.tags as { rotate?: string } | undefined;
  const rotation = Number(video.rotation ?? tags?.rotate ?? 0) || 0;
  const isTurned = Math.abs(rotation) % 180 === 90;
  const [width, height] = isTurned
    ? [video.height, video.width]
    : [video.width, video.height];
  const order = video.field_order;
  return {
    duration: Math.round(duration),
    size: data.format.size ?? 0,
    width,
    height,
    videoCodec: video.codec_name,
    profile: video.profile === undefined ? null : String(video.profile),
    pixelFormat: video.pix_fmt ?? null,
    rotation,
    isInterlaced: /^(tt|bb|tb|bt)$/.test(order ?? ""),
    audioCodec: audio?.codec_name ?? null,
  };
}

export interface Cost {
  cpuSec: number;
  memoryMb: number;
}

function run(
  args: string[],
  onSecond?: (_second: number) => void,
): Promise<Cost> {
  return new Promise((resolve, reject) => {
    const child = spawn(
      FFMPEG_PATH ?? "ffmpeg",
      ["-nostdin", "-hide_banner", "-benchmark", "-y", ...args],
      { stdio: ["ignore", "pipe", "pipe"] },
    );
    try {
      if (child.pid) setPriority(child.pid, constants.priority.PRIORITY_LOW);
    } catch {
      // It only runs a little less politely.
    }

    let line = "";
    child.stdout.on("data", (chunk: Buffer) => {
      line += chunk.toString();
      const lines = line.split("\n");
      line = lines.pop() ?? "";
      for (const one of lines) {
        const micros = /^out_time_us=(\d+)/.exec(one)?.[1];
        if (micros) onSecond?.(Number(micros) / 1e6);
      }
    });
    let said = "";
    child.stderr.on("data", (chunk: Buffer) => {
      said = (said + chunk.toString()).slice(-4 * LAST_WORDS);
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code !== 0) {
        reject(
          new Error(`ffmpeg ended with ${code}: ${said.slice(-LAST_WORDS)}`),
        );
        return;
      }
      const seconds = (name: string) =>
        Number(new RegExp(`${name}=([\\d.]+)s`).exec(said)?.[1] ?? 0);
      resolve({
        cpuSec: seconds("utime") + seconds("stime"),
        memoryMb: Number(/maxrss=(\d+)KiB/.exec(said)?.[1] ?? 0) / TO_MB,
      });
    });
  });
}

const VIDEO_ARGS = {
  COPY: () => ["-c:v", "copy"],
  ENCODE: ({ width, height }: Plan) => [
    ...["-vf", `scale=${width}:${height},setsar=1`],
    ...["-fpsmax", "30"],
    ...["-c:v", "libx264", "-preset", "veryfast", "-crf", "23"],
    ...["-maxrate", "2000k", "-bufsize", "4000k"],
    ...["-profile:v", "main", "-pix_fmt", "yuv420p"],
    // Every part can begin with a whole picture.
    ...["-force_key_frames", `expr:gte(t,n_forced*${SEGMENT_SEC})`],
    ...["-sc_threshold", "0", "-threads", THREADS, "-filter_threads", "1"],
  ],
};

const AUDIO_ARGS = {
  COPY: ["-c:a", "copy"],
  ENCODE: ["-c:a", "aac", "-b:a", "96k", "-ac", "2"],
  NONE: ["-an"],
};

/** Writes `index.m3u8` and its parts into `outDir`. */
export async function toHls(
  {
    input,
    outDir,
    plan,
    duration,
  }: {
    input: string;
    outDir: string;
    plan: Plan;
    duration: number;
  },
  onProgress?: (_fraction: number) => void,
): Promise<Cost> {
  await rm(outDir, { recursive: true, force: true });
  await mkdir(outDir, { recursive: true });
  return run(
    [
      // Reading the old picture takes a processor as well.
      ...(plan.video === "ENCODE" ? ["-threads", THREADS] : []),
      ...["-i", input, "-map", "0:v:0", "-map", "0:a:0?", "-sn", "-dn"],
      ...VIDEO_ARGS[plan.video](plan),
      ...AUDIO_ARGS[plan.audio],
      ...["-f", "hls", "-hls_time", String(SEGMENT_SEC)],
      ...["-hls_playlist_type", "vod", "-hls_flags", "independent_segments"],
      ...["-hls_segment_filename", path.join(outDir, "seg%05d.ts")],
      ...["-progress", "pipe:1", "-nostats"],
      path.join(outDir, "index.m3u8"),
    ],
    (second) => {
      if (duration > 0) onProgress?.(Math.min(1, second / duration));
    },
  );
}

export async function generateThumbnail(
  inputPath: string,
  outPath: string,
  atSeconds = 5,
): Promise<void> {
  await run([
    ...["-ss", String(atSeconds), "-i", inputPath, "-frames:v", "1"],
    ...["-vf", "scale='min(1280,iw)':-2", "-q:v", "3", outPath],
  ]);
}

export interface Parts {
  /** The playlist too. */
  files: string[];
  size: number;
  /** Seconds. A cut is only possible where a whole picture begins. */
  longest: number;
}

export async function readParts(outDir: string): Promise<Parts> {
  const files = (await readdir(outDir)).filter((file) =>
    /\.(ts|m3u8)$/.test(file),
  );
  const sizes = await Promise.all(
    files.map(async (file) => (await stat(path.join(outDir, file))).size),
  );
  const playlist = await readFile(path.join(outDir, "index.m3u8"), "utf8");
  const lengths = [...playlist.matchAll(/^#EXTINF:([\d.]+)/gm)].map(
    ([, length]) => Number(length),
  );
  if (lengths.length === 0) logger.warn({ outDir }, "playlist without parts");
  return {
    files,
    size: sizes.reduce((sum, size) => sum + size, 0),
    longest: Math.max(0, ...lengths),
  };
}
