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
} from "../lib/authorization";
import {
  changeChapters,
  readChapters,
  storedChapters,
} from "../lib/classroom/chapters";
import { forgetPositions } from "../lib/classroom/save-progress";
import { abilitiesOf } from "../lib/classroom/video";
import { deleteClassWithAttendance } from "../lib/deletions";
import { parseIndiaTime } from "../lib/india-time";
import { isMeetingLink } from "../lib/meeting-link";
import { announce } from "../lib/notifications/announce";
import { readTestNames, topicOfClass } from "../lib/test-names";
import { chaptersSchema } from "../schemas/classroom";
import { createTRPCRouter, permissionProcedure } from "../trpc";

export const classesRouter = createTRPCRouter({
  getLatestForCourse: permissionProcedure("class", "read")
    .input(z.object({ courseId: z.string() }))
    .query(async ({ ctx, input }) => {
      await requireCourseReadAccess(ctx, input.courseId);

      const cls = await ctx.db.class.findFirst({
        where: { courseId: input.courseId },
        orderBy: { createdAt: "desc" },
        select: { id: true },
      });
      return cls;
    }),

  createClass: permissionProcedure("class", "create")
    .input(
      z.object({
        classTitle: z.string().trim().min(1, {
          message: "Title is required",
        }),
        videoLink: z.string().nullable(),
        videoType: z.enum(["DRIVE", "YOUTUBE", "ZOOM", "HLS"]),
        videoId: z.string().optional(),
        courseId: z.string().trim().min(1),
        createdAt: z.string().optional(),
        folderId: z.string().optional(),
        folderName: z.string().optional(),
        // Live class fields
        classType: z.enum(["RECORDED", "LIVE"]).optional().default("RECORDED"),
        liveProvider: z.enum(["ZOOM", "GOOGLE_MEET"]).optional().nullable(),
        startTime: z.string().optional().nullable(),
        endTime: z.string().optional().nullable(),
        meetingUrl: z.string().optional().nullable(),
        meetingId: z.string().optional().nullable(),
        meetingPasscode: z.string().optional().nullable(),
        chapters: chaptersSchema.optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await requireCourseManageAccess(ctx, input.courseId);
      if (input.videoId) await requireVideoLinkAccess(ctx, input.videoId);
      if (input.folderId) {
        await requireFolderForCourse(ctx, input.folderId, input.courseId);
      }

      if (input.videoType === "HLS" && !input.videoId) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "HLS class requires a pre-created videoId",
        });
      }

      const classData = {
        title: input.classTitle,
        createdAt: input.createdAt ? new Date(input.createdAt) : new Date(),
        video: input.videoId
          ? { connect: { id: input.videoId } }
          : {
              create: {
                videoLink: isMeetingLink(input, input.videoLink)
                  ? null
                  : (input.videoLink ?? null),
                videoType: input.videoType,
                timeStamps: storedChapters(input.chapters ?? []),
              },
            },
        course: {
          connect: {
            id: input.courseId,
          },
        },
        // Live class fields
        classType: input.classType,
        liveProvider: input.liveProvider ?? null,
        startTime: input.startTime ? parseIndiaTime(input.startTime) : null,
        endTime: input.endTime ? parseIndiaTime(input.endTime) : null,
        meetingUrl: input.meetingUrl ?? null,
        meetingId: input.meetingId ?? null,
        meetingPasscode: input.meetingPasscode ?? null,
      };

      let createdClass;
      if (input.folderId) {
        createdClass = await ctx.db.class.create({
          data: {
            ...classData,
            Folder: { connect: { id: input.folderId } },
          },
        });
      } else if (input.folderName) {
        createdClass = await ctx.db.class.create({
          data: {
            ...classData,
            Folder: {
              create: {
                title: input.folderName,
                createdAt: input.createdAt
                  ? new Date(input.createdAt)
                  : new Date(),
              },
            },
          },
        });
      } else {
        createdClass = await ctx.db.class.create({ data: classData });
      }

      if (input.videoId && input.chapters) {
        const { chapters } = input;
        await changeChapters(ctx.db, input.videoId, () => chapters);
      }

      // Post activity to course chat group (fire-and-forget)
      const group = await ctx.db.chatGroup.findFirst({
        where: { courseId: input.courseId, type: "COURSE" },
      });
      if (group) {
        await ctx.db.message.create({
          data: {
            groupId: group.id,
            senderId: ctx.session.user.id,
            content: `📚 New class added: ${input.classTitle}`,
            type: "ACTIVITY",
            metadata: {
              event: "CLASS_CREATED",
              classId: createdClass.id,
              courseId: input.courseId,
            },
          },
        });
      }

      announce(ctx.db, {
        type: "CLASS_CREATED",
        objectId: createdClass.id,
        courseId: input.courseId,
        causedById: ctx.session.user.id,
        datedAt: createdClass.createdAt,
      });

      return createdClass;
    }),

  updateClass: permissionProcedure("class", "update")
    .input(
      z.object({
        classId: z.string(),
        courseId: z.string(),
        classTitle: z.string(),
        videoLink: z.string().nullable(),
        videoType: z.enum(["DRIVE", "YOUTUBE", "ZOOM", "HLS"]),
        videoId: z.string().optional(),
        folderId: z.string().optional(),
        folderName: z.string().optional(),
        createdAt: z.string().optional(),
        // Live class fields
        classType: z.enum(["RECORDED", "LIVE"]).optional().default("RECORDED"),
        liveProvider: z.enum(["ZOOM", "GOOGLE_MEET"]).optional().nullable(),
        startTime: z.string().optional().nullable(),
        endTime: z.string().optional().nullable(),
        meetingUrl: z.string().optional().nullable(),
        meetingId: z.string().optional().nullable(),
        meetingPasscode: z.string().optional().nullable(),
        chapters: chaptersSchema.optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const cls = await requireClassManageAccess(ctx, input.classId);
      if (cls.courseId !== input.courseId) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Class not found" });
      }

      const existingClass = await ctx.db.class.findUnique({
        where: { id: input.classId },
        include: { video: true },
      });

      if (!existingClass) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Class not found" });
      }
      if (input.videoId && input.videoId !== existingClass.videoId) {
        await requireVideoLinkAccess(ctx, input.videoId);
      }
      if (input.folderId && input.folderId !== existingClass.folderId) {
        await requireFolderForCourse(ctx, input.folderId, input.courseId);
      }

      const switchingToHls =
        input.videoType === "HLS" && existingClass.video.videoType !== "HLS";
      if (switchingToHls && !input.videoId) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Switching to HLS requires uploading a new video first.",
        });
      }

      const sendsMeetingLink = isMeetingLink(input, input.videoLink);
      const keepsRecording =
        sendsMeetingLink &&
        !isMeetingLink(existingClass, existingClass.video.videoLink);

      // Update video — for HLS, the upload flow already created the new Video row
      // and we re-point Class.videoId to it. For other types, mutate existing Video in place.
      if (
        input.videoType === "HLS" &&
        input.videoId &&
        input.videoId !== existingClass.video.id
      ) {
        await ctx.db.class.update({
          where: { id: input.classId },
          data: { video: { connect: { id: input.videoId } } },
        });
      } else if (input.videoType !== "HLS" && !keepsRecording) {
        const videoLink = sendsMeetingLink ? null : (input.videoLink ?? null);
        await ctx.db.video.update({
          where: { id: existingClass.video.id },
          data: { videoLink, videoType: input.videoType },
        });
        if (!isSameVideo(videoLink, existingClass.video.videoLink)) {
          await forgetPositions(ctx.db, existingClass.video.id);
        }
      }
      if (input.chapters) {
        const { chapters } = input;
        const videoId = input.videoId ?? existingClass.videoId;
        await changeChapters(ctx.db, videoId, () => chapters);
      }

      // Handle folder logic
      let finalFolderId: string | null = null;

      if (input.folderName) {
        // Create new folder
        const newFolder = await ctx.db.folder.create({
          data: {
            title: input.folderName,
            createdAt: new Date(input.createdAt ?? new Date()),
          },
        });
        finalFolderId = newFolder.id;
      } else if (input.folderId) {
        // Use existing folder
        finalFolderId = input.folderId;
      }
      // If neither folderName nor folderId is provided, finalFolderId remains null

      return ctx.db.class.update({
        where: { id: input.classId },
        data: {
          title: input.classTitle,
          createdAt: new Date(input.createdAt ?? new Date()),
          folderId: finalFolderId,
          // Live class fields
          classType: input.classType,
          liveProvider: input.liveProvider ?? null,
          startTime: input.startTime ? parseIndiaTime(input.startTime) : null,
          endTime: input.endTime ? parseIndiaTime(input.endTime) : null,
          meetingUrl: input.meetingUrl ?? null,
          meetingId: input.meetingId ?? null,
          meetingPasscode: input.meetingPasscode ?? null,
        },
        include: {
          video: true,
          Folder: true,
        },
      });
    }),

  /** Names for classes that only have a number, found in their tests. */
  nameIdeas: permissionProcedure("class", "update")
    .input(z.object({ courseId: z.string() }))
    .query(async ({ ctx, input }) => {
      await requireCourseManageAccess(ctx, input.courseId);
      const classes = await ctx.db.class.findMany({
        where: { courseId: input.courseId },
        select: {
          id: true,
          title: true,
          attachments: {
            where: { attachmentType: "ASSIGNMENT" },
            select: { testNames: true },
          },
        },
        orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      });
      return classes.flatMap(({ id, title, attachments }) => {
        const topics = attachments.flatMap(
          ({ testNames }) => readTestNames(testNames).topics,
        );
        const idea = topicOfClass(title, [...new Set(topics)]);
        return idea ? [{ classId: id, title: idea }] : [];
      });
    }),

  renameClasses: permissionProcedure("class", "update")
    .input(
      z.object({
        courseId: z.string(),
        names: z
          .array(
            z.object({
              classId: z.string(),
              title: z.string().trim().min(1, "Title is required").max(200),
            }),
          )
          .min(1)
          .max(200)
          .refine(
            (names) =>
              new Set(names.map((n) => n.classId)).size === names.length,
            "Each class can be named once",
          ),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { courseId, names } = input;
      await requireCourseManageAccess(ctx, courseId);

      const found = await ctx.db.class.count({
        where: { courseId, id: { in: names.map((name) => name.classId) } },
      });
      if (found !== names.length) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Class not found" });
      }

      return ctx.db.$transaction(
        names.map(({ classId, title }) =>
          ctx.db.class.update({
            where: { id: classId, courseId },
            data: { title },
            select: { id: true, title: true },
          }),
        ),
      );
    }),

  getClassDeletionInfo: permissionProcedure("class", "delete")
    .input(
      z.object({
        classId: z.string(),
      }),
    )
    .query(async ({ ctx, input }) => {
      await requireClassManageAccess(ctx, input.classId);

      const classInfo = await ctx.db.class.findUnique({
        where: { id: input.classId },
        include: {
          _count: {
            select: {
              attachments: true,
              Attendence: true,
            },
          },
          attachments: {
            include: {
              _count: {
                select: {
                  submissions: {
                    where: {
                      status: "SUBMITTED",
                    },
                  },
                },
              },
            },
          },
        },
      });

      if (!classInfo) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Class not found" });
      }

      const notesCount = await ctx.db.notes.count({
        where: {
          objectId: input.classId,
          category: "CLASS",
        },
      });

      const totalSubmissions = classInfo.attachments.reduce(
        (sum, attachment) => sum + attachment._count.submissions,
        0,
      );

      return {
        attachmentsCount: classInfo._count.attachments,
        attendanceCount: classInfo._count.Attendence,
        notesCount,
        totalSubmissions,
      };
    }),

  deleteClass: permissionProcedure("class", "delete")
    .input(
      z.object({
        classId: z.string(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await requireClassManageAccess(ctx, input.classId);

      return deleteClassWithAttendance(ctx.db, input.classId);
    }),

  getClassesByCourseId: permissionProcedure("class", "list")
    .input(
      z.object({
        courseId: z.string(),
      }),
    )
    .query(async ({ ctx, input }) => {
      await requireCourseReadAccess(ctx, input.courseId);

      return ctx.db.class.findMany({
        where: {
          courseId: input.courseId,
        },
        select: {
          id: true,
          title: true,
          courseId: true,
          folderId: true,
          classType: true,
          liveProvider: true,
          startTime: true,
          endTime: true,
          createdAt: true,
          updatedAt: true,
          Folder: { select: { id: true, title: true, createdAt: true } },
        },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      });
    }),

  getClassDetails: permissionProcedure("class", "read")
    .input(
      z.object({
        id: z.string(),
      }),
    )
    .query(async ({ ctx, input }) => {
      await requireClassReadAccess(ctx, input.id);

      const classDetails = await ctx.db.class.findUnique({
        where: {
          id: input.id,
        },
        include: {
          video: {
            omit: {
              rawObjectKey: true,
              uploadedById: true,
              errorMessage: true,
            },
          },
          Folder: true,
          attachments: {
            select: {
              id: true,
              title: true,
              details: true,
              detailsJson: true,
              attachmentType: true,
              link: true,
              maxSubmissions: true,
              classId: true,
              courseId: true,
              submissionMode: true,
              dueDate: true,
              createdAt: true,
              updatedAt: true,
            },
          },
        },
      });

      if (!classDetails) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Class not found" });
      }

      const { timeStamps, ...video } = classDetails.video;
      return {
        ...classDetails,
        video: {
          ...video,
          chapters: readChapters(timeStamps),
          can: abilitiesOf(video),
        },
      };
    }),
});
