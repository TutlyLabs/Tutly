import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { isSameVideo } from "@tutly/utils/video-link";

import {
  requireClassManageAccess,
  requireClassReadAccess,
  requireCourseManageAccess,
  requireCourseReadAccess,
  requireFolderForCourse,
  requireVideoLinkAccess,
} from "../../lib/authorization";
import { forgetPositions } from "../../lib/classroom/save-progress";
import { deleteClassWithAttendance } from "../../lib/deletions";
import { isMeetingLink } from "../../lib/meeting-link";
import { announce } from "../../lib/notifications/announce";
import { createTRPCRouter, protectedProcedure } from "../../trpc";
import {
  classTypeSchema,
  dryRunSchema,
  isoDateSchema,
  liveProviderSchema,
  requireGrant,
  titleSchema,
  videoTypeSchema,
} from "./shared";

/** `Class.videoId` is non-nullable, so every class owns a Video row. */
const videoSchema = z
  .object({
    type: videoTypeSchema.default("YOUTUBE"),
    link: z.string().trim().url().nullable().optional(),
    /** Required for HLS, whose row the upload pipeline creates first. */
    videoId: z.string().optional(),
  })
  .optional();

const liveSchema = z
  .object({
    provider: liveProviderSchema.optional(),
    startTime: isoDateSchema.optional(),
    endTime: isoDateSchema.optional(),
    meetingUrl: z.string().trim().url().optional(),
    meetingId: z.string().trim().optional(),
    meetingPasscode: z.string().trim().optional(),
  })
  .optional();

export const agentClassesRouter = createTRPCRouter({
  /** Compact list: enough to pick a class by name. */
  list: protectedProcedure
    .input(z.object({ courseId: z.string() }))
    .query(async ({ ctx, input }) => {
      await requireCourseReadAccess(ctx, input.courseId);

      const classes = await ctx.db.class.findMany({
        where: { courseId: input.courseId },
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          title: true,
          classType: true,
          startTime: true,
          createdAt: true,
          Folder: { select: { id: true, title: true } },
          _count: { select: { attachments: true, Attendence: true } },
        },
      });

      return classes.map((cls) => ({
        id: cls.id,
        title: cls.title,
        classType: cls.classType,
        startTime: cls.startTime,
        createdAt: cls.createdAt,
        folder: cls.Folder,
        assignmentCount: cls._count.attachments,
        attendanceCount: cls._count.Attendence,
      }));
    }),

  get: protectedProcedure
    .input(z.object({ classId: z.string() }))
    .query(async ({ ctx, input }) => {
      await requireClassReadAccess(ctx, input.classId);

      const cls = await ctx.db.class.findUnique({
        where: { id: input.classId },
        include: {
          video: {
            select: {
              id: true,
              videoType: true,
              videoLink: true,
              status: true,
            },
          },
          Folder: { select: { id: true, title: true } },
          attachments: {
            select: {
              id: true,
              title: true,
              attachmentType: true,
              submissionMode: true,
              dueDate: true,
            },
          },
          _count: { select: { Attendence: true } },
        },
      });

      if (!cls) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Class not found" });
      }

      return {
        id: cls.id,
        title: cls.title,
        courseId: cls.courseId,
        classType: cls.classType,
        liveProvider: cls.liveProvider,
        startTime: cls.startTime,
        endTime: cls.endTime,
        meetingUrl: cls.meetingUrl,
        createdAt: cls.createdAt,
        video: cls.video,
        folder: cls.Folder,
        assignments: cls.attachments,
        attendanceCount: cls._count.Attendence,
      };
    }),

  /**
   * Passing `classId` updates; omitting it creates. `folderName` is created if
   * absent, since a caller working from a folder's name has no id.
   */
  upsert: protectedProcedure
    .input(
      z.object({
        classId: z.string().optional(),
        courseId: z.string(),
        title: titleSchema,
        video: videoSchema,
        folderId: z.string().optional(),
        folderName: z.string().trim().min(1).optional(),
        classType: classTypeSchema.default("RECORDED"),
        live: liveSchema,
        /** For backdating an import; defaults to now.  */
        createdAt: isoDateSchema.optional(),
        dryRun: dryRunSchema,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const isUpdate = Boolean(input.classId);

      requireGrant(ctx.session, "class", isUpdate ? "update" : "create");

      if (input.classId) {
        const existing = await requireClassManageAccess(ctx, input.classId);
        if (existing.courseId !== input.courseId) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Class does not belong to the given course",
          });
        }
      } else {
        await requireCourseManageAccess(ctx, input.courseId);
      }

      if (input.folderId && input.folderName) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Pass folderId or folderName, not both",
        });
      }
      if (input.folderId) {
        await requireFolderForCourse(ctx, input.folderId, input.courseId);
      }
      if (input.video?.videoId) {
        await requireVideoLinkAccess(ctx, input.video.videoId);
      }

      const videoType = input.video?.type ?? "YOUTUBE";
      const videoLink = isMeetingLink(
        { classType: input.classType, meetingUrl: input.live?.meetingUrl },
        input.video?.link,
      )
        ? null
        : (input.video?.link ?? null);
      if (videoType === "HLS" && !input.video?.videoId) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message:
            "HLS classes need a videoId from the upload pipeline; upload the video first.",
        });
      }

      if (input.classType === "LIVE" && !input.live?.provider) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Live classes need live.provider",
        });
      }

      if (
        input.live?.startTime &&
        input.live.endTime &&
        input.live.endTime <= input.live.startTime
      ) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "live.endTime must be after live.startTime",
        });
      }

      if (input.dryRun) {
        return {
          dryRun: true as const,
          action: isUpdate ? ("update" as const) : ("create" as const),
          classId: input.classId ?? null,
          courseId: input.courseId,
          title: input.title,
          classType: input.classType,
          videoType,
          folder: input.folderName
            ? { create: input.folderName }
            : input.folderId
              ? { connect: input.folderId }
              : null,
        };
      }

      const liveFields = {
        classType: input.classType,
        liveProvider: input.live?.provider ?? null,
        startTime: input.live?.startTime ?? null,
        endTime: input.live?.endTime ?? null,
        meetingUrl: input.live?.meetingUrl ?? null,
        meetingId: input.live?.meetingId ?? null,
        meetingPasscode: input.live?.meetingPasscode ?? null,
      };

      // One transaction so a class never lands without its video or folder.
      const result = await ctx.db.$transaction(async (tx) => {
        let folderId = input.folderId ?? null;
        if (input.folderName) {
          const folder = await tx.folder.create({
            data: {
              title: input.folderName,
              createdAt: input.createdAt ?? new Date(),
            },
          });
          folderId = folder.id;
        }

        if (!input.classId) {
          return tx.class.create({
            // Relation form throughout: Prisma rejects a payload that mixes
            // scalar foreign keys with a nested relation op like `video.create`.
            data: {
              title: input.title,
              createdAt: input.createdAt ?? new Date(),
              course: { connect: { id: input.courseId } },
              ...(folderId ? { Folder: { connect: { id: folderId } } } : {}),
              ...liveFields,
              video: input.video?.videoId
                ? { connect: { id: input.video.videoId } }
                : {
                    create: {
                      videoLink,
                      videoType,
                    },
                  },
            },
            include: { video: true, Folder: true },
          });
        }

        const existing = await tx.class.findUniqueOrThrow({
          where: { id: input.classId },
          include: { video: true },
        });

        // HLS re-points at the pipeline's new Video row; others mutate in place.
        if (
          videoType === "HLS" &&
          input.video?.videoId &&
          input.video.videoId !== existing.videoId
        ) {
          await tx.class.update({
            where: { id: input.classId },
            data: { video: { connect: { id: input.video.videoId } } },
          });
        } else if (input.video && videoType !== "HLS") {
          await tx.video.update({
            where: { id: existing.videoId },
            data: { videoLink, videoType },
          });
          if (!isSameVideo(videoLink, existing.video.videoLink)) {
            await forgetPositions(tx, existing.videoId);
          }
        }

        return tx.class.update({
          where: { id: input.classId },
          data: {
            title: input.title,
            ...(input.createdAt ? { createdAt: input.createdAt } : {}),
            // Only touched when specified, so an update cannot orphan the class.
            ...(input.folderName || input.folderId ? { folderId } : {}),
            ...liveFields,
          },
          include: { video: true, Folder: true },
        });
      });

      if (!isUpdate) {
        announce(ctx.db, {
          type: "CLASS_CREATED",
          objectId: result.id,
          courseId: result.courseId,
          causedById: ctx.session.user.id,
          datedAt: result.createdAt,
        });
      }

      return {
        dryRun: false as const,
        action: isUpdate ? ("update" as const) : ("create" as const),
        class: {
          id: result.id,
          title: result.title,
          courseId: result.courseId,
          classType: result.classType,
          startTime: result.startTime,
          folder: result.Folder,
          video: { id: result.video.id, videoType: result.video.videoType },
        },
      };
    }),

  /** Attendance goes with the class; its assignments stay in the course. */
  delete: protectedProcedure
    .input(z.object({ classId: z.string(), dryRun: dryRunSchema }))
    .mutation(async ({ ctx, input }) => {
      requireGrant(ctx.session, "class", "delete");
      await requireClassManageAccess(ctx, input.classId);

      const cls = await ctx.db.class.findUnique({
        where: { id: input.classId },
        include: {
          _count: { select: { attachments: true, Attendence: true } },
          attachments: {
            select: {
              _count: {
                select: { submissions: { where: { status: "SUBMITTED" } } },
              },
            },
          },
        },
      });

      if (!cls) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Class not found" });
      }

      const submittedCount = cls.attachments.reduce(
        (total, attachment) => total + attachment._count.submissions,
        0,
      );

      const impact = {
        classId: cls.id,
        title: cls.title,
        attachments: cls._count.attachments,
        attendanceRecords: cls._count.Attendence,
        submittedSubmissions: submittedCount,
      };

      if (input.dryRun) return { dryRun: true as const, impact };

      await deleteClassWithAttendance(ctx.db, input.classId);
      return { dryRun: false as const, deleted: true as const, impact };
    }),
});
