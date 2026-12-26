import { randomUUID } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { z } from "zod";

import type { StoredNotice } from "../lib/college-notices/notices";
import type { TRPCContext } from "../trpc";
import { enqueueAndForget } from "../jobs/enqueue";
import {
  noticeMessage,
  notifyCollegeNotice,
} from "../jobs/notify-college-notice";
import { requireUser } from "../lib/authorization";
import {
  canChangeNotice,
  canWriteNotices,
  countPeople,
  officeOf,
  readNotices,
  readNotYet,
  readStored,
} from "../lib/college-notices/notices";
import {
  countReaders,
  noticesGroupId,
  readersSchema,
} from "../lib/college-notices/readers";
import {
  idempotencyKeySchema,
  idempotentId,
  isUniqueViolation,
} from "../lib/idempotency";
import { getSendingSettings } from "../lib/notifications/settings";
import { cursorSchema, idSchema, toCursorPage } from "../schemas/common";
import { createTRPCRouter, permissionProcedure } from "../trpc";

const EVENT = "COLLEGE_NOTICE" as const;

const wordsSchema = z.object({
  title: z.string().trim().min(1).max(120),
  text: z.string().trim().min(1).max(4000),
});

/** Staff of a college. Whoever has none has no notices either. */
function requireWriter(ctx: TRPCContext) {
  const user = requireUser(ctx);
  const { organizationId } = user;
  if (!organizationId || !canWriteNotices(user)) {
    throw new TRPCError({ code: "FORBIDDEN" });
  }
  return { user, organizationId };
}

const notFound = (what: string) =>
  new TRPCError({ code: "NOT_FOUND", message: `${what} not found` });

/** A notice of this college that is still there. */
async function requireNotice(ctx: TRPCContext, id: string) {
  const { user, organizationId } = requireWriter(ctx);
  const notice = await ctx.db.message.findUnique({
    where: {
      id,
      deletedAt: null,
      group: { type: "COLLEGE", organizationId },
    },
    select: { id: true, senderId: true, content: true, metadata: true },
  });
  if (!notice) throw notFound("Notice");
  return { user, organizationId, notice };
}

async function requireOwnNotice(ctx: TRPCContext, id: string) {
  const found = await requireNotice(ctx, id);
  if (!canChangeNotice(found.user, found.notice.senderId)) {
    throw new TRPCError({ code: "FORBIDDEN" });
  }
  return found;
}

/** Only a file this person has just put there, never an address they name. */
async function findFile(ctx: TRPCContext, userId: string, fileId: string) {
  const file = await ctx.db.file.findFirst({
    where: { id: fileId, uploadedById: userId, isUploaded: true },
    select: { name: true, publicUrl: true },
  });
  if (!file?.publicUrl) throw notFound("File");
  return { name: file.name, url: file.publicUrl };
}

const aboutNotice = (id: string) => ({
  eventType: EVENT,
  causedObjects: { path: ["messageId"], equals: id },
});

const writing = permissionProcedure("chat", "manage");

export const collegeNoticesRouter = createTRPCRouter({
  /** The newest first. Students get only those that are for them. */
  list: permissionProcedure("chat", "list")
    .input(
      z.object({
        query: z.string().trim().max(100).default(""),
        cursor: z.object({ at: z.date(), id: idSchema }).nullish(),
        limit: z.number().int().min(1).max(50).default(20),
      }),
    )
    .query(async ({ ctx, input: { query, cursor, limit } }) => {
      const { user } = ctx.session;
      const page = await readNotices(ctx.db, user, {
        query,
        limit,
        cursor: cursor ?? null,
      });
      const { organizationId } = user;
      if (!organizationId || cursor)
        return { ...page, people: 0, office: null };
      const [people, office] = await Promise.all([
        countPeople(ctx.db, organizationId),
        officeOf(ctx.db, organizationId),
      ]);
      return {
        ...page,
        people,
        /** Whom a question goes to. */
        office: canWriteNotices(user) ? null : office,
      };
    }),

  markRead: permissionProcedure("chat", "list").mutation(async ({ ctx }) => {
    const { id: userId, organizationId } = ctx.session.user;
    if (!organizationId) return;
    const groupId = noticesGroupId(organizationId);
    const group = await ctx.db.chatGroup.findUnique({
      where: { id: groupId },
      select: { id: true },
    });
    if (!group) return;
    const lastReadAt = new Date();
    await ctx.db.$transaction([
      ctx.db.groupMember.upsert({
        where: { groupId_userId: { groupId, userId } },
        create: { groupId, userId, lastReadAt },
        update: { lastReadAt },
      }),
      ctx.db.notification.updateMany({
        where: { intendedForId: userId, readAt: null, eventType: EVENT },
        data: { readAt: lastReadAt },
      }),
    ]);
  }),

  /** What the page for a new notice offers. */
  options: writing.query(async ({ ctx }) => {
    const { organizationId } = requireWriter(ctx);
    const [courses, settings] = await Promise.all([
      ctx.db.course.findMany({
        where: {
          createdBy: { organizationId },
          isPublished: true,
          OR: [{ endDate: null }, { endDate: { gt: new Date() } }],
        },
        select: { id: true, title: true },
        orderBy: [{ title: "asc" }, { id: "asc" }],
      }),
      getSendingSettings(ctx.db),
    ]);
    const { enabled, events, audience } = settings;
    return {
      courses,
      /** A switch that rings nowhere would be a false promise. */
      canRing: enabled && events[EVENT] && audience.everyone,
    };
  }),

  /** How many people that would be, before it is sent. */
  count: writing.input(readersSchema).query(({ ctx, input }) => {
    const { user, organizationId } = requireWriter(ctx);
    return countReaders(ctx.db, organizationId, user.id, input);
  }),

  one: writing
    .input(z.object({ id: idSchema }))
    .query(async ({ ctx, input }) => {
      const { notice } = await requireOwnNotice(ctx, input.id);
      const { title, file, roles, courseIds } = readStored(notice.metadata);
      return {
        id: notice.id,
        text: notice.content,
        title,
        file,
        roles,
        courseIds,
      };
    }),

  send: writing
    .input(
      wordsSchema.extend({
        readers: readersSchema,
        fileId: idSchema.optional(),
        onPhone: z.boolean().default(false),
        idempotencyKey: idempotencyKeySchema,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { user, organizationId } = requireWriter(ctx);
      const { readers, title, text, fileId, onPhone, idempotencyKey } = input;
      const courseIds = [...new Set(readers.courseIds)];
      const known = await ctx.db.course.count({
        where: {
          id: { in: courseIds },
          isPersonal: false,
          createdBy: { organizationId },
        },
      });
      if (known !== courseIds.length) throw notFound("Course");
      const chosen = { roles: [...new Set(readers.roles)], courseIds };
      const counts = await countReaders(
        ctx.db,
        organizationId,
        user.id,
        chosen,
      );
      if (counts.length === 0) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Nobody would read it. Choose a course or a role.",
        });
      }
      const file = fileId ? await findFile(ctx, user.id, fileId) : null;

      const groupId = noticesGroupId(organizationId);
      await ctx.db.chatGroup.createMany({
        data: {
          id: groupId,
          organizationId,
          createdById: user.id,
          name: "College notices",
          type: "COLLEGE",
          postingPolicy: "ADMINS_ONLY",
        },
        skipDuplicates: true,
      });
      const id = idempotencyKey
        ? idempotentId(user.id, `notice:${organizationId}`, idempotencyKey)
        : randomUUID();
      const stored: StoredNotice = {
        ...chosen,
        title,
        onPhone,
        file,
        changedAt: null,
      };
      try {
        await ctx.db.message.create({
          data: {
            id,
            groupId,
            senderId: user.id,
            content: text,
            metadata: stored,
          },
        });
      } catch (error) {
        if (!isUniqueViolation(error)) throw error;
      }
      void enqueueAndForget(notifyCollegeNotice, { noticeId: id }, { key: id });
      return { id };
    }),

  /** Who reads it stays, because they have been told already. */
  change: writing
    .input(
      wordsSchema.extend({
        id: idSchema,
        /** Null takes the file away. Without it the file stays. */
        fileId: idSchema.nullish(),
      }),
    )
    .mutation(async ({ ctx, input: { id, title, text, fileId } }) => {
      const { user, notice } = await requireOwnNotice(ctx, id);
      const stored = readStored(notice.metadata);
      const next: StoredNotice = {
        ...stored,
        title,
        changedAt: new Date().toISOString(),
      };
      if (fileId === null) next.file = null;
      else if (fileId) next.file = await findFile(ctx, user.id, fileId);
      await ctx.db.$transaction([
        ctx.db.message.update({
          where: { id },
          data: { content: text, metadata: next },
        }),
        ctx.db.notification.updateMany({
          where: aboutNotice(id),
          data: { message: noticeMessage(title) },
        }),
      ]);
      return { id };
    }),

  delete: writing
    .input(z.object({ id: idSchema }))
    .mutation(async ({ ctx, input: { id } }) => {
      await requireOwnNotice(ctx, id);
      await ctx.db.$transaction([
        ctx.db.message.update({
          where: { id },
          data: { deletedAt: new Date() },
        }),
        ctx.db.notification.deleteMany({ where: aboutNotice(id) }),
      ]);
      return { id };
    }),

  /** Who has not read it. Students never learn this. */
  notYet: writing
    .input(cursorSchema.extend({ id: idSchema }))
    .query(async ({ ctx, input: { id, cursor, limit } }) => {
      const { organizationId } = await requireNotice(ctx, id);
      const { all, missing, rows } = await readNotYet(
        ctx.db,
        organizationId,
        id,
        { limit, cursor: cursor ?? null },
      );
      return { all, missing, ...toCursorPage(rows, limit) };
    }),
});
