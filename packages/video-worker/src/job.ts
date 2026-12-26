import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Job } from "bullmq";
import { UnrecoverableError } from "bullmq";

import { convert, masterPlaylist } from "./convert.js";
import { db } from "./db.js";
import { env } from "./env.js";
import { generateThumbnail, probeSource } from "./ffmpeg.js";
import { logger } from "./logger.js";
import { notifyUploader } from "./notify.js";
import { planFor } from "./plan.js";
import { deleteObject, downloadObject, publicUrl, uploadFile } from "./s3.js";

export interface VideoJobData {
  videoId: string;
  rawObjectKey: string;
  requestId?: string;
  trace?: Record<string, string>;
}

const HLS_BASE_PREFIX = "videos/hls";

/** Shares of the whole, by what takes the time. */
const WEIGHTS = {
  COPY: { download: 40, convert: 20, upload: 40 },
  ENCODE: { download: 5, convert: 85, upload: 10 },
};
const UPLOADS_AT_ONCE = 4;
/** Longer than anybody waits before "Try again". */
export const KEEP_RAW_MS = 7 * 24 * 60 * 60_000;

type ProgressUpdater = (_overallPct: number, _step: string) => Promise<void>;

function buildProgressUpdater(
  videoId: string,
  job: Job | undefined,
): ProgressUpdater {
  let last = "";
  return async (overallPct, step) => {
    const pct = Math.max(0, Math.min(100, Math.round(overallPct)));
    const now = `${pct} ${step}`;
    if (now === last) return;
    last = now;
    try {
      await db.video.update({
        where: { id: videoId },
        data: { progress: pct, progressStep: step },
      });
      if (job) await job.updateProgress(pct);
    } catch (e) {
      logger.warn({ err: e, videoId }, "progress update failed");
    }
  };
}

export async function processVideoJob(
  data: VideoJobData,
  job?: Job,
): Promise<void> {
  const { videoId, rawObjectKey } = data;
  const log = logger.child({ videoId });

  const workDir = path.join(env.WORK_DIR, videoId);
  const rawPath = path.join(workDir, path.basename(rawObjectKey));
  const outDir = path.join(workDir, "hls");
  const videoDir = path.join(outDir, "video");

  log.info("starting video job");

  // Mark started
  await db.video.update({
    where: { id: videoId },
    data: {
      processStartedAt: new Date(),
      processEndedAt: null,
      progress: 0,
      progressStep: "Queued",
      errorMessage: null,
    },
  });

  const setProgress = buildProgressUpdater(videoId, job);
  const isLastTry = !job || job.attemptsMade + 1 >= (job.opts.attempts ?? 1);

  try {
    await mkdir(outDir, { recursive: true });

    await setProgress(0, "Downloading");
    const size = await downloadObject(rawObjectKey, rawPath);
    log.info({ size }, "raw downloaded");

    const source = await probeSource(rawPath).catch((error: unknown) => {
      // The file does not get better by waiting.
      throw new UnrecoverableError(
        error instanceof Error ? error.message : "The file cannot be read",
      );
    });
    const { duration } = source;
    const planned = planFor(source);
    log.info({ source, plan: planned }, "probed source");

    const converted = await convert(
      { input: rawPath, outDir: videoDir, source, plan: planned },
      (done, { video }) => {
        const { download, convert: share } = WEIGHTS[video];
        const step = video === "COPY" ? "Repackaging" : "Encoding";
        void setProgress(download + share * done, step);
      },
    );
    const { plan, parts, cost } = converted;
    log.info(
      { plan, cost, parts: parts.files.length, longest: parts.longest },
      "converted",
    );

    const masterPath = path.join(outDir, "master.m3u8");
    await writeFile(masterPath, masterPlaylist(converted, duration), "utf8");

    const thumbPath = path.join(outDir, "thumbnail.jpg");
    const hasThumbnail = await generateThumbnail(
      rawPath,
      thumbPath,
      Math.min(5, Math.max(1, Math.floor(duration / 20))),
    ).then(
      () => true,
      (err: unknown) => {
        log.warn({ err }, "thumbnail generation failed (non-fatal)");
        return false;
      },
    );

    const hlsPrefix = `${HLS_BASE_PREFIX}/${videoId}`;
    const { upload } = WEIGHTS[plan.video];
    let uploaded = 0;
    const waiting = [...parts.files];
    const uploadNext = async () => {
      for (let name = waiting.shift(); name; name = waiting.shift()) {
        const isPlaylist = name.endsWith(".m3u8");
        await uploadFile(
          `${hlsPrefix}/video/${name}`,
          path.join(videoDir, name),
          {
            contentType: isPlaylist
              ? "application/vnd.apple.mpegurl"
              : "video/MP2T",
            cacheControl: isPlaylist
              ? "public, max-age=30"
              : "public, max-age=2592000, immutable",
          },
        );
        uploaded += 1;
        const share = (upload * uploaded) / parts.files.length;
        await setProgress(100 - upload + share, "Uploading");
      }
    };
    await Promise.all(Array.from({ length: UPLOADS_AT_ONCE }, uploadNext));

    let thumbnailUrl: string | null = null;
    if (hasThumbnail) {
      const key = `${hlsPrefix}/thumbnail.jpg`;
      await uploadFile(key, thumbPath, {
        contentType: "image/jpeg",
        cacheControl: "public, max-age=2592000, immutable",
      }).then(
        () => (thumbnailUrl = publicUrl(key)),
        (err: unknown) =>
          log.warn({ err }, "thumbnail upload failed (non-fatal)"),
      );
    }

    // Last, so that nobody finds a playlist whose parts are missing.
    await uploadFile(`${hlsPrefix}/master.m3u8`, masterPath, {
      contentType: "application/vnd.apple.mpegurl",
      cacheControl: "public, max-age=30",
    });
    const hlsPlaylistUrl = publicUrl(`${hlsPrefix}/master.m3u8`);

    await db.video.update({
      where: { id: videoId },
      data: {
        status: "READY",
        hlsPlaylistUrl,
        thumbnailUrl,
        duration,
        videoLink: hlsPlaylistUrl,
        errorMessage: null,
        progress: 100,
        progressStep: "Ready",
        processEndedAt: new Date(),
        rawObjectKey: null,
      },
    });
    if (job) await job.updateProgress(100);

    log.info({ duration }, "video ready");

    await deleteObject(rawObjectKey);
    await notifyUploader(videoId, "READY");
  } catch (err) {
    log.error({ err, isLastTry }, "video job failed");
    // The upload stays, so that another try has something to work with.
    if (!isLastTry && !(err instanceof UnrecoverableError)) throw err;
    const raw = err instanceof Error ? err.message : String(err);
    const errorMessage = raw.length > 500 ? raw.slice(0, 500) + "…" : raw;
    await db.video.update({
      where: { id: videoId },
      data: {
        status: "FAILED",
        errorMessage,
        progressStep: "Failed",
        processEndedAt: new Date(),
      },
    });
    await notifyUploader(videoId, "FAILED");
    throw err;
  } finally {
    await rm(workDir, { recursive: true, force: true }).catch(() => undefined);
  }
}
