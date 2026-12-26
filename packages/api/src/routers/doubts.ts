import { TRPCError } from "@trpc/server";
import { z } from "zod";

import type { TRPCContext } from "../trpc";
import {
  canManageCourse,
  requireClassReadAccess,
  requireCourseReadAccess,
  requireRecordOwner,
  requireSharedClassAccess,
  requireUser,
  requireUserInOrganization,
} from "../lib/authorization";
import { numbersOf } from "../lib/class-numbers";
import { secondSchema } from "../schemas/classroom";
import {
  classIdSchema,
  idSchema,
  paginationSchema,
  toPage,
} from "../schemas/common";
import {
  createTRPCRouter,
  permissionProcedure,
  protectedProcedure,
} from "../trpc";

const textSchema = z.string().trim().min(1, "Write something first").max(4000);
const MAX_ANSWERS = 50;

const POST = {
  id: true,
  description: true,
  createdAt: true,
  user: {
    select: { id: true, username: true, name: true, image: true, role: true },
  },
} as const;

const notFound = () =>
  new TRPCError({ code: "NOT_FOUND", message: "Question not found" });

async function requireQuestion(ctx: TRPCContext, id: string) {
  const question = await ctx.db.doubt.findUnique({
    where: { id },
    select: { id: true, userId: true, courseId: true, classId: true },
  });
  if (!question?.courseId) throw notFound();
  const course = await requireCourseReadAccess(ctx, question.courseId);
  return { question, course };
}

/** People delete what they wrote; those who run the course, anything in it. */
function requireAuthorOrManager(
  ctx: TRPCContext,
  post: { userId: string },
  course: Parameters<typeof canManageCourse>[1],
) {
  const user = requireUser(ctx);
  if (post.userId !== user.id && !canManageCourse(user, course)) {
    throw notFound();
  }
}

export const doubtsRouter = createTRPCRouter({
  /** Questions about a class with their answers, newest question first. */
  ofClass: permissionProcedure("doubt", "list")
    .input(paginationSchema.extend({ classId: classIdSchema }))
    .query(async ({ ctx, input }) => {
      const { classId, page, limit } = input;
      await requireClassReadAccess(ctx, classId);
      const where = { classId };
      const [questions, total] = await Promise.all([
        ctx.db.doubt.findMany({
          where,
          orderBy: [{ createdAt: "desc" }, { id: "asc" }],
          skip: (page - 1) * limit,
          take: limit,
          select: {
            ...POST,
            title: true,
            atSec: true,
            response: {
              orderBy: { createdAt: "asc" },
              take: MAX_ANSWERS,
              select: POST,
            },
          },
        }),
        ctx.db.doubt.count({ where }),
      ]);
      const post = (row: (typeof questions)[number]["response"][number]) => ({
        id: row.id,
        text: row.description ?? "",
        by: row.user,
        at: row.createdAt,
      });
      const items = questions.map(({ response, title, atSec, ...row }) => ({
        ...post(row),
        title,
        /** The second of the video it is about. */
        atSec,
        answers: response.map(post),
      }));
      return toPage(items, total, input);
    }),

  ask: permissionProcedure("doubt", "create")
    .input(
      z.object({
        classId: classIdSchema,
        text: textSchema,
        /** Leave it out for a question about the whole class. */
        atSec: secondSchema.optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const cls = await requireSharedClassAccess(ctx, input.classId);
      return ctx.db.doubt.create({
        data: {
          description: input.text,
          userId: ctx.session.user.id,
          courseId: cls.courseId,
          classId: cls.id,
          atSec: input.atSec,
        },
        select: { id: true },
      });
    }),

  answer: permissionProcedure("doubt", "respond")
    .input(z.object({ questionId: idSchema, text: textSchema }))
    .mutation(async ({ ctx, input }) => {
      const { question } = await requireQuestion(ctx, input.questionId);
      const { id: userId, name } = ctx.session.user;
      const answer = await ctx.db.response.create({
        data: { description: input.text, userId, doubtId: question.id },
        select: { id: true },
      });
      if (question.userId !== userId) {
        const { courseId, classId } = question;
        await ctx.db.notification.create({
          data: {
            intendedForId: question.userId,
            causedById: userId,
            eventType: "DOUBT_RESPONDED",
            mediumSent: "NOTIFICATION",
            message: `${name} answered your question`,
            causedObjects: { doubtId: question.id },
            customLink: classId
              ? `/courses/class?id=${courseId}&classId=${classId}`
              : `/doubts/${question.id}`,
          },
        });
      }
      return answer;
    }),

  /** Only the own words. Nobody edits what somebody else wrote. */
  change: permissionProcedure("doubt", "create")
    .input(
      z.object({
        kind: z.enum(["question", "answer"]),
        id: idSchema,
        text: textSchema,
      }),
    )
    .mutation(async ({ ctx, input: { kind, id, text } }) => {
      const own = { id, userId: ctx.session.user.id };
      const { count } =
        kind === "question"
          ? // The field holds an old title as well, so both become one text.
            await ctx.db.doubt.updateMany({
              where: own,
              data: { title: null, description: text },
            })
          : await ctx.db.response.updateMany({
              where: own,
              data: { description: text },
            });
      if (count === 0) throw notFound();
      return { id };
    }),

  /** Takes the answers with it. */
  deleteQuestion: permissionProcedure("doubt", "delete")
    .input(z.object({ questionId: idSchema }))
    .mutation(async ({ ctx, input }) => {
      const { question, course } = await requireQuestion(ctx, input.questionId);
      requireAuthorOrManager(ctx, question, course);
      await ctx.db.doubt.delete({ where: { id: question.id } });
      return { id: question.id };
    }),

  deleteAnswer: permissionProcedure("doubt", "delete")
    .input(z.object({ answerId: idSchema }))
    .mutation(async ({ ctx, input }) => {
      const answer = await ctx.db.response.findUnique({
        where: { id: input.answerId },
        select: { id: true, userId: true, doubtId: true },
      });
      if (!answer) throw notFound();
      const { course } = await requireQuestion(ctx, answer.doubtId);
      requireAuthorOrManager(ctx, answer, course);
      await ctx.db.response.delete({ where: { id: answer.id } });
      return { id: answer.id };
    }),

  getDoubtById: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => {
      const doubt = await ctx.db.doubt.findUnique({
        where: { id: input.id },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              username: true,
              image: true,
              role: true,
            },
          },
          course: {
            select: {
              id: true,
              title: true,
              createdBy: { select: { name: true } },
            },
          },
          class: { select: { id: true, title: true } },
          response: {
            include: {
              user: {
                select: {
                  id: true,
                  name: true,
                  username: true,
                  image: true,
                  role: true,
                },
              },
            },
            orderBy: { createdAt: "asc" },
          },
        },
      });
      if (!doubt) return null;
      if (doubt.courseId) {
        await requireCourseReadAccess(ctx, doubt.courseId);
      } else {
        await requireUserInOrganization(ctx, doubt.userId);
        requireRecordOwner(ctx, doubt, { allowStaff: true });
      }

      // Find the community group for this course
      const group = doubt.courseId
        ? await ctx.db.chatGroup.findFirst({
            where: { courseId: doubt.courseId, type: "COURSE" },
            select: { id: true },
          })
        : null;

      const classNumber =
        doubt.courseId && doubt.class
          ? ((await numbersOf(ctx.db, doubt.courseId)).get(doubt.class.id) ??
            null)
          : null;

      return { doubt, classNumber, communityGroupId: group?.id ?? null };
    }),
});
