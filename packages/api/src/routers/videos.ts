import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  DeleteObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  UploadPartCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { createLogger, requestIdHeaders } from "@tutly/logger";

import type { TRPCContext } from "../trpc";
import {
  canManageCourse,
  isStaff,
  organizationUserFilter,
  requireCourseManageAccess,
  requireVideoViewAccess,
} from "../lib/authorization";
import { parseRanges } from "../lib/classroom/ranges";
import { learnLength, saveProgress } from "../lib/classroom/save-progress";
import { recordAct } from "../lib/engagement/record-act";
import { createOutboundFetch } from "../lib/outbound";
import { AWS_BUCKET_NAME, AWS_S3_URL, s3Client } from "../lib/s3";
import { idSchema } from "../schemas/common";
import {
  createTRPCRouter,
  permissionProcedure,
  protectedProcedure,
} from "../trpc";

const logger = createLogger("api:videos");

const fetch = createOutboundFetch({
  service: "Video processing",
  timeoutMs: 10_000,
});

/** Somebody looks at a form meanwhile. */
const askWorker = createOutboundFetch({
  service: "Video processing",
  timeoutMs: 2_000,
});

const VIDEO_WORKER_URL = process.env.VIDEO_WORKER_URL;
const VIDEO_WORKER_SECRET = process.env.VIDEO_WORKER_SECRET;

const ALLOWED_VIDEO_MIME = new Set([
  "video/mp4",
  "video/mpeg",
  "video/quicktime",
  "video/x-msvideo",
  "video/x-matroska",
  "video/webm",
]);

/** A day of video is more than anyone uploads. */
const secondSchema = z.number().int().min(0).max(86_400);

const MAX_VIDEO_BYTES = 5 * 1024 * 1024 * 1024;

function extOf(filename: string): string {
  const dot = filename.lastIndexOf(".");
  return dot === -1 ? "" : filename.slice(dot).toLowerCase();
}

/**
 * Video carries no direct course link — only `Class[]`, which may be empty
 * while an upload is still in flight. So: once a video is linked to classes,
 * scope on managing one of those courses; before that, fall back to the
 * uploader-or-staff rule its sibling procedures already use.
 */
async function requireVideoManageAccess(ctx: TRPCContext, videoId: string) {
  const user = ctx.session?.user;
  if (!user) throw new TRPCError({ code: "UNAUTHORIZED" });

  const video = await ctx.db.video.findUnique({
    where: { id: videoId },
    select: {
      id: true,
      status: true,
      uploadedById: true,
      rawObjectKey: true,
      class: { select: { courseId: true } },
    },
  });
  if (!video)
    throw new TRPCError({ code: "NOT_FOUND", message: "Video not found" });

  const courseIds = video.class
    .map((c) => c.courseId)
    .filter((id): id is string => Boolean(id));

  if (courseIds.length > 0) {
    for (const courseId of courseIds) {
      try {
        await requireCourseManageAccess(ctx, courseId);
        return video;
      } catch {
        // Try the next course this video is used in.
      }
    }
    throw new TRPCError({ code: "NOT_FOUND", message: "Video not found" });
  }

  if (video.uploadedById !== user.id) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Video not found" });
  }
  return video;
}

async function enqueueWorker(videoId: string, rawObjectKey: string) {
  if (!VIDEO_WORKER_URL || !VIDEO_WORKER_SECRET) {
    throw new Error(
      "Video worker not configured (VIDEO_WORKER_URL / VIDEO_WORKER_SECRET missing).",
    );
  }
  const res = await fetch(`${VIDEO_WORKER_URL}/enqueue`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Worker-Secret": VIDEO_WORKER_SECRET,
      ...requestIdHeaders(),
    },
    body: JSON.stringify({ videoId, rawObjectKey }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Worker enqueue failed (${res.status}): ${text}`);
  }
}

/** Nobody should upload a gigabyte that nothing can turn into a video. */
async function isWorkerReady() {
  if (!VIDEO_WORKER_URL || !VIDEO_WORKER_SECRET) return false;
  try {
    const response = await askWorker(`${VIDEO_WORKER_URL}/health/ready`);
    return response.ok;
  } catch {
    return false;
  }
}

export const videosRouter = createTRPCRouter({
  /** Ask it before offering an upload. */
  canUpload: permissionProcedure("class", "create").query(async () => ({
    isReady: await isWorkerReady(),
  })),

  requestUpload: protectedProcedure
    .input(
      z.object({
        fileName: z.string().min(1).max(256),
        fileSize: z.number().int().positive().max(MAX_VIDEO_BYTES),
        mimeType: z.string(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      if (!ALLOWED_VIDEO_MIME.has(input.mimeType)) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: `Unsupported video MIME type: ${input.mimeType}`,
        });
      }

      const user = ctx.session.user;
      if (user.role !== "INSTRUCTOR" && user.role !== "ADMIN") {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Only instructors can upload class videos",
        });
      }

      const video = await ctx.db.video.create({
        data: {
          videoType: "HLS",
          status: "UPLOADING",
          uploadedById: user.id,
        },
      });

      const rawObjectKey = `videos/raw/${video.id}${extOf(input.fileName)}`;

      const command = new PutObjectCommand({
        Bucket: AWS_BUCKET_NAME,
        Key: rawObjectKey,
        ContentType: input.mimeType,
        // Raw uploads are transient; never cache through CDN.
        CacheControl: "private, no-store",
      });

      const uploadUrl = await getSignedUrl(s3Client, command, {
        expiresIn: 3600,
      });

      await ctx.db.video.update({
        where: { id: video.id },
        data: { rawObjectKey },
      });

      return {
        videoId: video.id,
        uploadUrl,
        rawObjectKey,
      };
    }),

  uploadComplete: protectedProcedure
    .input(z.object({ videoId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const video = await ctx.db.video.findUnique({
        where: { id: input.videoId },
      });
      if (!video) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Video not found" });
      }
      if (video.uploadedById !== ctx.session.user.id) {
        throw new TRPCError({ code: "FORBIDDEN" });
      }
      if (!video.rawObjectKey) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Video has no raw upload key",
        });
      }

      // Authoritative size check: trust S3, not the client.
      let head;
      try {
        head = await s3Client.send(
          new HeadObjectCommand({
            Bucket: AWS_BUCKET_NAME,
            Key: video.rawObjectKey,
          }),
        );
      } catch {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Upload not found in storage",
        });
      }
      const actualSize = head.ContentLength ?? 0;
      if (actualSize <= 0) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Empty upload",
        });
      }
      if (actualSize > MAX_VIDEO_BYTES) {
        await s3Client
          .send(
            new DeleteObjectCommand({
              Bucket: AWS_BUCKET_NAME,
              Key: video.rawObjectKey,
            }),
          )
          .catch(() => undefined);
        await ctx.db.video.update({
          where: { id: input.videoId },
          data: { status: "FAILED", errorMessage: "Upload exceeds size limit" },
        });
        throw new TRPCError({
          code: "PAYLOAD_TOO_LARGE",
          message: "Upload exceeds size limit",
        });
      }

      await ctx.db.video.update({
        where: { id: input.videoId },
        data: { status: "PROCESSING", errorMessage: null },
      });

      try {
        await enqueueWorker(input.videoId, video.rawObjectKey);
      } catch (e) {
        await ctx.db.video.update({
          where: { id: input.videoId },
          data: {
            status: "FAILED",
            errorMessage:
              e instanceof Error ? e.message : "Failed to enqueue worker",
          },
        });
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to enqueue video processing",
        });
      }

      return { success: true };
    }),

  getStatus: protectedProcedure
    .input(z.object({ videoId: z.string() }))
    .query(async ({ ctx, input }) => {
      const user = ctx.session.user;
      const video = await ctx.db.video.findUnique({
        where: { id: input.videoId },
        select: {
          id: true,
          status: true,
          videoType: true,
          hlsPlaylistUrl: true,
          thumbnailUrl: true,
          captionsUrl: true,
          duration: true,
          errorMessage: true,
          progress: true,
          progressStep: true,
          processStartedAt: true,
          processEndedAt: true,
          uploadedById: true,
          class: {
            select: {
              courseId: true,
              course: {
                select: {
                  id: true,
                  createdById: true,
                  createdBy: { select: { organizationId: true } },
                  courseAdmins: { select: { id: true } },
                },
              },
            },
          },
        },
      });
      if (!video) {
        throw new TRPCError({ code: "NOT_FOUND" });
      }

      const { uploadedById, class: videoClasses, ...rest } = video;

      const isManager = videoClasses.some(
        (cls) => cls.course && canManageCourse(user, cls.course),
      );
      const isUploader = uploadedById === user.id;
      let allowed = isManager || isUploader;

      if (!allowed && videoClasses.length > 0) {
        const courseIds = videoClasses
          .map((c) => c.courseId)
          .filter(Boolean) as string[];
        if (courseIds.length > 0) {
          const adminCourseIds = (user.adminForCourses ?? []).map(
            (c: { id: string }) => c.id,
          );
          if (courseIds.some((id) => adminCourseIds.includes(id))) {
            allowed = true;
          } else {
            const enrollment = await ctx.db.enrolledUsers.findFirst({
              where: {
                username: user.username,
                courseId: { in: courseIds },
              },
              select: { id: true },
            });
            if (enrollment) allowed = true;
          }
        }
      }

      if (!allowed) {
        throw new TRPCError({ code: "FORBIDDEN" });
      }

      // Strip internal fields from the wire response.
      return rest;
    }),

  retry: permissionProcedure("video", "retry")
    .input(z.object({ videoId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const video = await requireVideoManageAccess(ctx, input.videoId);
      if (!video.rawObjectKey) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "No raw upload to retry",
        });
      }
      if (video.status === "UPLOADING") {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Upload still in progress — wait for it to complete",
        });
      }

      await ctx.db.video.update({
        where: { id: input.videoId },
        data: { status: "PROCESSING", errorMessage: null },
      });

      try {
        await enqueueWorker(input.videoId, video.rawObjectKey);
      } catch (e) {
        await ctx.db.video.update({
          where: { id: input.videoId },
          data: {
            status: "FAILED",
            errorMessage:
              e instanceof Error ? e.message : "Failed to enqueue worker",
          },
        });
        throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      }
      return { success: true };
    }),

  listRuns: protectedProcedure
    .input(
      z
        .object({
          status: z
            .enum(["all", "UPLOADING", "PROCESSING", "READY", "FAILED"])
            .default("all"),
          limit: z.number().int().min(1).max(100).default(50),
        })
        .optional()
        .default({ status: "all", limit: 50 }),
    )
    .query(async ({ ctx, input }) => {
      const user = ctx.session.user;
      if (user.role === "STUDENT") {
        throw new TRPCError({ code: "FORBIDDEN" });
      }

      const isAdmin = user.role === "INSTRUCTOR" || user.role === "ADMIN";
      const adminCourseIds: string[] = isAdmin
        ? []
        : (user.adminForCourses ?? []).map((c: { id: string }) => c.id);

      const orgWhere = {
        OR: [
          { uploadedById: user.id },
          {
            class: {
              some: { course: { createdBy: organizationUserFilter(user) } },
            },
          },
        ],
      };

      const where = {
        videoType: "HLS" as const,
        ...(input.status !== "all" ? { status: input.status } : {}),
        ...(isAdmin
          ? orgWhere
          : adminCourseIds.length
            ? { class: { some: { courseId: { in: adminCourseIds } } } }
            : { id: "__none__" }), // mentors with no admin-courses see nothing
      };

      const videos = await ctx.db.video.findMany({
        where,
        orderBy: [{ updatedAt: "desc" }],
        take: input.limit,
        select: {
          id: true,
          status: true,
          progress: true,
          progressStep: true,
          duration: true,
          errorMessage: true,
          processStartedAt: true,
          processEndedAt: true,
          createdAt: true,
          updatedAt: true,
          hlsPlaylistUrl: true,
          thumbnailUrl: true,
          class: {
            select: {
              id: true,
              title: true,
              courseId: true,
              course: { select: { title: true } },
            },
          },
        },
      });

      const counts = await ctx.db.video.groupBy({
        by: ["status"],
        where: {
          videoType: "HLS",
          ...(isAdmin
            ? orgWhere
            : adminCourseIds.length
              ? { class: { some: { courseId: { in: adminCourseIds } } } }
              : { id: "__none__" }),
        },
        _count: { _all: true },
      });

      const countMap: Record<string, number> = {
        UPLOADING: 0,
        PROCESSING: 0,
        READY: 0,
        FAILED: 0,
      };
      for (const c of counts) countMap[c.status] = c._count._all;

      return { runs: videos, counts: countMap };
    }),

  abandon: protectedProcedure
    .input(z.object({ videoId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      // Used when user cancels upload before linking to a class.
      const video = await ctx.db.video.findUnique({
        where: { id: input.videoId },
        include: { class: { select: { id: true } } },
      });
      if (!video) return { success: true };
      if (video.uploadedById !== ctx.session.user.id) {
        throw new TRPCError({ code: "FORBIDDEN" });
      }
      if (video.class.length > 0) {
        throw new TRPCError({
          code: "PRECONDITION_FAILED",
          message: "Video is already linked to a class",
        });
      }

      if (video.rawObjectKey) {
        try {
          await s3Client.send(
            new DeleteObjectCommand({
              Bucket: AWS_BUCKET_NAME,
              Key: video.rawObjectKey,
            }),
          );
        } catch (e) {
          logger.warn(
            {
              err: e,
              videoId: input.videoId,
              rawObjectKey: video.rawObjectKey,
            },
            "failed to delete raw video object",
          );
        }
      }

      await ctx.db.video.delete({ where: { id: input.videoId } });
      return { success: true };
    }),

  /**
   * A player's report, about once a minute and when the student pauses or
   * leaves. Older apps send the position only, which proves no watching.
   */
  saveProgress: permissionProcedure("video", "progress")
    .input(
      z.object({
        videoId: idSchema,
        positionSec: secondSchema,
        durationSec: secondSchema.optional(),
        /** Real playing time since the previous report. */
        playedSec: secondSchema.optional(),
        /** The parts of the video that were played, from and until. */
        seen: z
          .array(z.tuple([secondSchema, secondSchema]))
          .max(50)
          .optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { videoId, ...report } = input;
      const { user } = ctx.session;
      const video = await requireVideoViewAccess(ctx, videoId);
      if (report.durationSec && isStaff(user)) {
        await learnLength(ctx.db, user.id, videoId, report.durationSec);
      }
      const saved = await saveProgress(ctx.db, user.id, video, report);
      recordAct(ctx.db, { type: "video.watched", userId: user.id, videoId });
      return { success: true, doneAt: saved.doneAt };
    }),

  getProgress: permissionProcedure("video", "progress")
    .input(z.object({ videoId: z.string() }))
    .query(async ({ ctx, input }) => {
      const row = await ctx.db.videoProgress.findUnique({
        where: {
          userId_videoId: {
            userId: ctx.session.user.id,
            videoId: input.videoId,
          },
        },
        select: {
          positionSec: true,
          durationSec: true,
          completedAt: true,
          updatedAt: true,
          watchedRanges: true,
        },
      });
      if (!row) return null;
      const { watchedRanges, ...place } = row;
      return { ...place, watched: parseRanges(watchedRanges) };
    }),

  startMultipartUpload: protectedProcedure
    .input(
      z.object({
        videoId: z.string(),
        mimeType: z.string(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const user = ctx.session.user;
      if (user.role !== "INSTRUCTOR" && user.role !== "ADMIN") {
        throw new TRPCError({ code: "FORBIDDEN" });
      }
      if (!ALLOWED_VIDEO_MIME.has(input.mimeType)) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: `Unsupported video MIME type: ${input.mimeType}`,
        });
      }
      const video = await ctx.db.video.findUnique({
        where: { id: input.videoId },
        select: { uploadedById: true, rawObjectKey: true },
      });
      if (!video) throw new TRPCError({ code: "NOT_FOUND" });
      if (video.uploadedById !== user.id) {
        throw new TRPCError({ code: "FORBIDDEN" });
      }
      if (!video.rawObjectKey) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Video has no raw upload key",
        });
      }
      const out = await s3Client.send(
        new CreateMultipartUploadCommand({
          Bucket: AWS_BUCKET_NAME,
          Key: video.rawObjectKey,
          ContentType: input.mimeType,
          CacheControl: "private, no-store",
        }),
      );
      if (!out.UploadId) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "S3 did not return an UploadId",
        });
      }
      return { uploadId: out.UploadId, key: video.rawObjectKey };
    }),

  signMultipartParts: protectedProcedure
    .input(
      z.object({
        videoId: z.string(),
        uploadId: z.string(),
        partNumbers: z
          .array(z.number().int().min(1).max(10000))
          .min(1)
          .max(100),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const user = ctx.session.user;
      // Same gate as startMultipartUpload: signing part URLs is the same write.
      if (user.role !== "INSTRUCTOR" && user.role !== "ADMIN") {
        throw new TRPCError({ code: "FORBIDDEN" });
      }
      const video = await ctx.db.video.findUnique({
        where: { id: input.videoId },
        select: { uploadedById: true, rawObjectKey: true },
      });
      if (!video) throw new TRPCError({ code: "NOT_FOUND" });
      if (video.uploadedById !== user.id) {
        throw new TRPCError({ code: "FORBIDDEN" });
      }
      if (!video.rawObjectKey) {
        throw new TRPCError({ code: "BAD_REQUEST" });
      }
      const urls = await Promise.all(
        input.partNumbers.map(async (n) => {
          const cmd = new UploadPartCommand({
            Bucket: AWS_BUCKET_NAME,
            Key: video.rawObjectKey!,
            UploadId: input.uploadId,
            PartNumber: n,
          });
          const url = await getSignedUrl(s3Client, cmd, { expiresIn: 3600 });
          return { partNumber: n, url };
        }),
      );
      return { urls };
    }),

  completeMultipartUpload: protectedProcedure
    .input(
      z.object({
        videoId: z.string(),
        uploadId: z.string(),
        parts: z
          .array(
            z.object({
              partNumber: z.number().int().min(1).max(10000),
              etag: z.string().min(1),
            }),
          )
          .min(1),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const user = ctx.session.user;
      // Same gate as startMultipartUpload.
      if (user.role !== "INSTRUCTOR" && user.role !== "ADMIN") {
        throw new TRPCError({ code: "FORBIDDEN" });
      }
      const video = await ctx.db.video.findUnique({
        where: { id: input.videoId },
        select: { uploadedById: true, rawObjectKey: true },
      });
      if (!video) throw new TRPCError({ code: "NOT_FOUND" });
      if (video.uploadedById !== user.id) {
        throw new TRPCError({ code: "FORBIDDEN" });
      }
      if (!video.rawObjectKey) {
        throw new TRPCError({ code: "BAD_REQUEST" });
      }
      const sorted = [...input.parts].sort(
        (a, b) => a.partNumber - b.partNumber,
      );
      await s3Client.send(
        new CompleteMultipartUploadCommand({
          Bucket: AWS_BUCKET_NAME,
          Key: video.rawObjectKey,
          UploadId: input.uploadId,
          MultipartUpload: {
            Parts: sorted.map((p) => ({
              PartNumber: p.partNumber,
              ETag: p.etag,
            })),
          },
        }),
        // Joining the parts of a large video is slow on the storage side.
        { requestTimeout: 120_000 },
      );
      return { success: true };
    }),

  abortMultipartUpload: protectedProcedure
    .input(z.object({ videoId: z.string(), uploadId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const user = ctx.session.user;
      // Same gate as startMultipartUpload.
      if (user.role !== "INSTRUCTOR" && user.role !== "ADMIN") {
        throw new TRPCError({ code: "FORBIDDEN" });
      }
      const video = await ctx.db.video.findUnique({
        where: { id: input.videoId },
        select: { uploadedById: true, rawObjectKey: true },
      });
      if (!video) return { success: true };
      if (video.uploadedById !== user.id) {
        throw new TRPCError({ code: "FORBIDDEN" });
      }
      if (!video.rawObjectKey) return { success: true };
      await s3Client
        .send(
          new AbortMultipartUploadCommand({
            Bucket: AWS_BUCKET_NAME,
            Key: video.rawObjectKey,
            UploadId: input.uploadId,
          }),
        )
        .catch(() => undefined);
      return { success: true };
    }),
});

export const _videoExports = { AWS_S3_URL };
