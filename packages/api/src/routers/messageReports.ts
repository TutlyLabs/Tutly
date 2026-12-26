import { TRPCError } from "@trpc/server";
import { z } from "zod";

import type { TRPCContext } from "../trpc";
import { requireUser } from "../lib/authorization";
import { idempotentId } from "../lib/idempotency";
import { judgesOf, mayJudge, readReports } from "../lib/message-reports";
import { toMessage } from "../lib/notifications/message";
import { idSchema } from "../schemas/common";
import { createTRPCRouter, permissionProcedure } from "../trpc";

const EVENT = "CUSTOM_MESSAGE" as const;
const REPORTED_HREF = "/community/reported";

/** What somebody else wrote in a chat this person is in. */
async function requireReportable(ctx: TRPCContext, messageId: string) {
  const user = requireUser(ctx);
  const message = await ctx.db.message.findUnique({
    where: {
      id: messageId,
      deletedAt: null,
      type: { not: "ACTIVITY" },
      senderId: { not: user.id },
      group: {
        type: { not: "COLLEGE" },
        members: { some: { userId: user.id } },
      },
    },
    select: { id: true, senderId: true },
  });
  if (!message) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Message not found" });
  }
  return { user, message };
}

const reading = permissionProcedure("chat", "manage");

export const messageReportsRouter = createTRPCRouter({
  /** Who reads a report, before it is sent. */
  judges: permissionProcedure("chat", "read")
    .input(z.object({ messageId: idSchema }))
    .query(async ({ ctx, input }) => {
      const { user, message } = await requireReportable(ctx, input.messageId);
      const { people, isCollege } = await judgesOf(
        ctx.db,
        user.organizationId,
        message.senderId,
      );
      return {
        isCollege,
        name: people[0]?.name ?? null,
        others: Math.max(0, people.length - 1),
      };
    }),

  report: permissionProcedure("chat", "read")
    .input(
      z.object({
        messageId: idSchema,
        reason: z.string().trim().max(500).default(""),
      }),
    )
    .mutation(async ({ ctx, input: { messageId, reason } }) => {
      const { user, message } = await requireReportable(ctx, messageId);
      const { organizationId } = user;
      const { count } = await ctx.db.messageReport.createMany({
        data: {
          messageId,
          organizationId,
          reporterId: user.id,
          reason: reason || null,
        },
        skipDuplicates: true,
      });
      if (count === 0) return { isNew: false };

      const [{ people }, decided] = await Promise.all([
        judgesOf(ctx.db, organizationId, message.senderId),
        ctx.db.messageReport.count({
          where: { messageId, decidedAt: { not: null } },
        }),
      ]);
      await ctx.db.notification.createMany({
        data: people
          .filter(({ id }) => id !== user.id)
          .map(({ id }) => ({
            // More reports of the same message are one notification.
            id: idempotentId(id, "message-report", `${messageId}:${decided}`),
            intendedForId: id,
            eventType: EVENT,
            mediumSent: "NOTIFICATION" as const,
            message: toMessage(
              "Somebody reported a message",
              "Have a look and decide what happens with it.",
            ),
            customLink: REPORTED_HREF,
            causedObjects: { reportedMessageId: messageId },
          })),
        skipDuplicates: true,
      });
      return { isNew: true };
    }),

  list: reading
    .input(
      z.object({
        isDone: z.boolean().default(false),
        cursor: z.object({ at: z.date(), id: idSchema }).nullish(),
        limit: z.number().int().min(1).max(50).default(20),
      }),
    )
    .query(({ ctx, input: { cursor, ...page } }) =>
      readReports(ctx.db, ctx.session.user, {
        ...page,
        cursor: cursor ?? null,
      }),
    ),

  decide: reading
    .input(
      z.object({
        messageId: idSchema,
        decision: z.enum(["DELETED", "KEPT"]),
      }),
    )
    .mutation(async ({ ctx, input: { messageId, decision } }) => {
      const { user } = ctx.session;
      if (!(await mayJudge(ctx.db, user, messageId))) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Report not found" });
      }
      const decidedAt = new Date();
      await ctx.db.$transaction(async (tx) => {
        const open = { messageId, decidedAt: null };
        const reports = await tx.messageReport.findMany({
          where: open,
          select: { reporterId: true },
        });
        const { count } = await tx.messageReport.updateMany({
          where: open,
          data: { decision, decidedAt, decidedById: user.id },
        });
        if (count === 0) {
          throw new TRPCError({
            code: "CONFLICT",
            message: "Somebody else has decided this already.",
          });
        }
        await tx.notification.updateMany({
          where: {
            eventType: EVENT,
            customLink: REPORTED_HREF,
            readAt: null,
            causedObjects: { path: ["reportedMessageId"], equals: messageId },
          },
          data: { readAt: decidedAt },
        });
        const message = await tx.message.findUniqueOrThrow({
          where: { id: messageId },
          select: { groupId: true, metadata: true, deletedAt: true },
        });
        if (decision === "DELETED") {
          await tx.message.update({
            where: { id: messageId },
            data: {
              deletedAt: message.deletedAt ?? decidedAt,
              isPinned: false,
              metadata: {
                ...(message.metadata as object | null),
                deletedByCollege: true,
              },
            },
          });
          await tx.notification.deleteMany({
            where: {
              eventType: { in: ["DIRECT_MESSAGE", "CHAT_MENTION"] },
              causedObjects: { path: ["messageId"], equals: messageId },
            },
          });
        }
        await tx.notification.createMany({
          data: reports
            .filter(({ reporterId }) => reporterId !== user.id)
            .map(({ reporterId }) => ({
              intendedForId: reporterId,
              eventType: EVENT,
              mediumSent: "NOTIFICATION" as const,
              message:
                decision === "DELETED"
                  ? toMessage(
                      "The message you reported was deleted",
                      "Thank you for telling the college.",
                    )
                  : toMessage(
                      "The college looked at the message you reported",
                      "They found nothing wrong with it, so it stays.",
                    ),
              customLink: `/community?g=${message.groupId}`,
              causedObjects: { reportedMessageId: messageId },
            })),
        });
      });
      return { messageId, decision };
    }),
});
