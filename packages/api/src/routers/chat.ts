import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { createTRPCRouter, protectedProcedure } from "../trpc";
import type { TRPCContext } from "../trpc";
import {
  organizationUserFilter,
  requireUser,
  requireUserInOrganization,
} from "../lib/authorization";
import {
  idempotencyKeySchema,
  idempotentId,
  isUniqueViolation,
} from "../lib/idempotency";
import { cursorSchema, idSchema, toCursorPage } from "../schemas/common";

const MESSAGE_PAGE_SIZE = 40;
const MAX_NEW_MESSAGES = 200;
const MAX_PINNED_MESSAGES = 100;
/** The client shows "99+" from here on, so counting further is wasted. */
const MAX_UNREAD = 100;
const CHAT_NOTIFICATION_EVENTS = ["DIRECT_MESSAGE", "CHAT_MENTION"] as const;

function notificationPreview(type: string, content: string) {
  if (type === "IMAGE") return "📷 Photo";
  if (type === "FILE") return "📎 File";
  return content.slice(0, 100);
}

/**
 * Batch tenancy filter for the member-id lists this router accepts. Kept local
 * and set-based because `requireUserInOrganization` is one query per id and
 * these inputs carry up to 100.
 *
 * Note: `GroupMember.role` (ADMIN/MEMBER) is group-local and orthogonal to the
 * global `Role` enum — group admin checks below stay runtime checks against
 * GroupMember and must not be folded into the permission model.
 */
async function requireUsersInOrganization(ctx: TRPCContext, userIds: string[]) {
  const actor = requireUser(ctx);
  const ids = Array.from(new Set(userIds)).filter((id) => id !== actor.id);
  if (ids.length === 0) return;

  // A null-org user matches nobody: tenancy is never satisfied by two nulls.
  if (!actor.organizationId) {
    throw new TRPCError({ code: "NOT_FOUND", message: "User not found" });
  }

  const found = await ctx.db.user.count({
    where: { id: { in: ids }, organizationId: actor.organizationId },
  });
  // NOT_FOUND over FORBIDDEN: a cross-tenant user id must not be confirmed.
  if (found !== ids.length) {
    throw new TRPCError({ code: "NOT_FOUND", message: "User not found" });
  }
}

export const chatRouter = createTRPCRouter({
  // List groups the current user belongs to. `compact` leaves members out of
  // everything but DMs; installed apps still expect the full list.
  getMyGroups: protectedProcedure
    .input(z.object({ compact: z.boolean().default(false) }).optional())
    .query(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      const memberships = await ctx.db.groupMember.findMany({
        where: { userId },
        include: {
          group: {
            include: {
              course: { select: { id: true, title: true, image: true } },
            },
          },
        },
        orderBy: [{ group: { updatedAt: "desc" } }, { groupId: "asc" }],
      });

      const [activity, members] = await Promise.all([
        ctx.db.$queryRaw<
          Array<{
            groupId: string;
            lastMessageId: string | null;
            memberCount: number;
            unreadCount: number;
          }>
        >`
          select gm."groupId",
            (
              select m.id from "Message" m
              where m."groupId" = gm."groupId" and m."deletedAt" is null
              order by m."createdAt" desc, m.id desc limit 1
            ) as "lastMessageId",
            (
              select count(*) from "GroupMember" o
              where o."groupId" = gm."groupId"
            )::int as "memberCount",
            (
              select count(*) from (
                select 1 from "Message" m
                where m."groupId" = gm."groupId" and m."deletedAt" is null
                  and m."senderId" <> ${userId}
                  and (gm."lastReadAt" is null or m."createdAt" > gm."lastReadAt")
                limit ${MAX_UNREAD}
              ) unread
            )::int as "unreadCount"
          from "GroupMember" gm
          where gm."userId" = ${userId}`,
        ctx.db.groupMember.findMany({
          where: {
            groupId: { in: memberships.map((m) => m.groupId) },
            ...(input?.compact ? { group: { type: "DIRECT" } } : {}),
          },
          select: {
            groupId: true,
            userId: true,
            user: { select: { id: true, name: true, username: true, image: true } },
          },
        }),
      ]);

      const lastMessages = await ctx.db.message.findMany({
        where: {
          id: { in: activity.flatMap((a) => a.lastMessageId ?? []) },
        },
        include: {
          sender: { select: { id: true, name: true, username: true, image: true } },
        },
      });

      const activityByGroup = new Map(activity.map((a) => [a.groupId, a]));
      const membersByGroup = new Map<
        string,
        Array<Omit<(typeof members)[number], "groupId">>
      >();
      for (const { groupId, ...member } of members) {
        const list = membersByGroup.get(groupId) ?? [];
        list.push(member);
        membersByGroup.set(groupId, list);
      }

      return memberships.map((m) => ({
        ...m.group,
        members: membersByGroup.get(m.groupId) ?? [],
        messages: lastMessages.filter((message) => message.groupId === m.groupId),
        memberRole: m.role,
        lastReadAt: m.lastReadAt,
        memberCount: activityByGroup.get(m.groupId)?.memberCount ?? 0,
        unreadCount: activityByGroup.get(m.groupId)?.unreadCount ?? 0,
      }));
    }),

  // Members of one group, oldest first. Also backs @mention suggestions.
  getMembers: protectedProcedure
    .input(
      cursorSchema.extend({
        groupId: idSchema,
        search: z.string().trim().max(100).optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const membership = await ctx.db.groupMember.findUnique({
        where: {
          groupId_userId: { groupId: input.groupId, userId: ctx.session.user.id },
        },
        select: { id: true },
      });
      if (!membership) throw new TRPCError({ code: "FORBIDDEN" });

      const members = await ctx.db.groupMember.findMany({
        where: {
          groupId: input.groupId,
          ...(input.search && {
            user: {
              OR: [
                { name: { contains: input.search, mode: "insensitive" } },
                { username: { contains: input.search, mode: "insensitive" } },
              ],
            },
          }),
        },
        select: {
          id: true,
          userId: true,
          role: true,
          user: {
            select: { id: true, name: true, username: true, image: true, role: true },
          },
        },
        orderBy: [{ joinedAt: "asc" }, { id: "asc" }],
        take: input.limit + 1,
        ...(input.cursor && { cursor: { id: input.cursor }, skip: 1 }),
      });
      return toCursorPage(members, input.limit);
    }),

  // Get messages for a group (cursor pagination)
  getMessages: protectedProcedure
    .input(
      z.object({
        groupId: z.string(),
        cursor: z.string().optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;

      const member = await ctx.db.groupMember.findUnique({
        where: { groupId_userId: { groupId: input.groupId, userId } },
      });
      if (!member) throw new TRPCError({ code: "FORBIDDEN" });

      const messages = await ctx.db.message.findMany({
        where: { groupId: input.groupId },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: MESSAGE_PAGE_SIZE + 1,
        cursor: input.cursor ? { id: input.cursor } : undefined,
        include: {
          sender: { select: { id: true, name: true, username: true, image: true } },
          reactions: {
            include: { user: { select: { id: true, name: true } } },
          },
          replyTo: {
            include: {
              sender: { select: { id: true, name: true, username: true, image: true } },
            },
          },
        },
      });

      let nextCursor: string | undefined;
      if (messages.length > MESSAGE_PAGE_SIZE) {
        nextCursor = messages.pop()!.id;
      }

      return { messages: messages.reverse(), nextCursor };
    }),

  // Poll for new messages since a timestamp
  getNewMessages: protectedProcedure
    .input(
      z.object({
        groupId: z.string(),
        since: z.date(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      const member = await ctx.db.groupMember.findUnique({
        where: { groupId_userId: { groupId: input.groupId, userId } },
      });
      if (!member) throw new TRPCError({ code: "FORBIDDEN" });

      const messages = await ctx.db.message.findMany({
        where: {
          groupId: input.groupId,
          createdAt: { gt: input.since },
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: MAX_NEW_MESSAGES,
        include: {
          sender: { select: { id: true, name: true, username: true, image: true } },
          reactions: { include: { user: { select: { id: true, name: true } } } },
          replyTo: {
            include: {
              sender: { select: { id: true, name: true, username: true, image: true } },
            },
          },
        },
      });
      return messages.reverse();
    }),

  // Send a message
  sendMessage: protectedProcedure
    .input(
      z.object({
        groupId: z.string(),
        content: z.string().min(1).max(4000),
        replyToId: z.string().optional(),
        type: z.enum(["TEXT", "IMAGE", "FILE"]).default("TEXT"),
        metadata: z.record(z.string(), z.unknown()).optional(),
        idempotencyKey: idempotencyKeySchema,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      const member = await ctx.db.groupMember.findUnique({
        where: { groupId_userId: { groupId: input.groupId, userId } },
        include: {
          group: { select: { type: true, postingPolicy: true } },
        },
      });
      if (!member) throw new TRPCError({ code: "FORBIDDEN" });

      // Honor the group's posting policy: ADMINS_ONLY locks out non-admins.
      if (
        (member.group as any).postingPolicy === "ADMINS_ONLY" &&
        member.role !== "ADMIN"
      ) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "You are not allowed to post in this group.",
        });
      }

      // A replyTo from another group would pull that group's message into this
      // group's thread view for every member here.
      if (input.replyToId) {
        const replyTo = await ctx.db.message.findUnique({
          where: { id: input.replyToId },
          select: { groupId: true },
        });
        if (!replyTo || replyTo.groupId !== input.groupId) {
          throw new TRPCError({ code: "NOT_FOUND" });
        }
      }

      const id = input.idempotencyKey
        ? idempotentId(userId, `message:${input.groupId}`, input.idempotencyKey)
        : undefined;
      const include = {
        sender: { select: { id: true, name: true, username: true, image: true } },
        reactions: { include: { user: { select: { id: true, name: true } } } },
        replyTo: {
          include: {
            sender: { select: { id: true, name: true, username: true, image: true } },
          },
        },
      } as const;

      let message;
      try {
        message = await ctx.db.message.create({
          data: {
            id,
            groupId: input.groupId,
            senderId: userId,
            content: input.content,
            type: input.type as any,
            replyToId: input.replyToId,
            metadata: input.metadata as any,
          },
          include,
        });
      } catch (error) {
        if (!id || !isUniqueViolation(error)) throw error;
        return ctx.db.message.findUniqueOrThrow({ where: { id }, include });
      }

      // bump group updatedAt
      await ctx.db.chatGroup.update({
        where: { id: input.groupId },
        data: { updatedAt: new Date() },
      });

      // Fire notifications (fire-and-forget)
      void (async () => {
        try {
          const group = await ctx.db.chatGroup.findUnique({
            where: { id: input.groupId },
            select: { type: true },
          });
          if (!group) return;
          const sender = await ctx.db.user.findUnique({
            where: { id: userId },
            select: { name: true },
          });
          const senderName = sender?.name ?? "Someone";
          const causedObjects = { groupId: input.groupId, messageId: message.id };

          if (group.type === "DIRECT") {
            // Notify the other person in a DM
            const other = await ctx.db.groupMember.findFirst({
              where: { groupId: input.groupId, userId: { not: userId } },
              select: { userId: true },
            });
            if (other) {
              await ctx.db.notification.create({
                data: {
                  message: `${senderName}: ${notificationPreview(input.type, input.content)}`,
                  eventType: "DIRECT_MESSAGE" as any,
                  causedObjects,
                  causedById: userId,
                  intendedForId: other.userId,
                  mediumSent: "NOTIFICATION" as any,
                  customLink: `/community?g=${input.groupId}`,
                },
              });
            }
          } else if (input.type === "TEXT") {
            // Detect @mentions and notify mentioned users
            const mentions = [...input.content.matchAll(/@(\w+)/g)].map((m) => m[1]!);
            if (mentions.length > 0) {
              const mentionedUsers = await ctx.db.user.findMany({
                where: {
                  username: { in: mentions },
                  id: { not: userId },
                  groupMemberships: { some: { groupId: input.groupId } },
                },
                select: { id: true },
              });
              await ctx.db.notification.createMany({
                data: mentionedUsers.map((mentionedUser) => ({
                  message: `${senderName} mentioned you: ${notificationPreview(input.type, input.content)}`,
                  eventType: "CHAT_MENTION" as const,
                  causedObjects,
                  causedById: userId,
                  intendedForId: mentionedUser.id,
                  mediumSent: "NOTIFICATION" as const,
                  customLink: `/community?g=${input.groupId}`,
                })),
              });
            }
          }

          // The message may have been deleted while notifications were being created.
          const current = await ctx.db.message.findUnique({
            where: { id: message.id },
            select: { deletedAt: true },
          });
          if (!current || current.deletedAt) {
            await ctx.db.notification.deleteMany({
              where: { causedObjects: { path: ["messageId"], equals: message.id } },
            });
          }
        } catch {
          // Notification errors should never fail the message send
        }
      })();

      return message;
    }),

  // Delete own message (soft)
  deleteMessage: protectedProcedure
    .input(z.object({ messageId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      const msg = await ctx.db.message.findUnique({ where: { id: input.messageId } });
      if (!msg) throw new TRPCError({ code: "NOT_FOUND" });

      const member = await ctx.db.groupMember.findUnique({
        where: { groupId_userId: { groupId: msg.groupId, userId } },
      });
      if (!member) throw new TRPCError({ code: "FORBIDDEN" });
      if (msg.senderId !== userId && member.role !== "ADMIN") {
        throw new TRPCError({ code: "FORBIDDEN" });
      }

      const legacyWindowEnd = new Date(msg.createdAt.getTime() + 2 * 60 * 1000);
      const [deleted] = await ctx.db.$transaction([
        ctx.db.message.update({
          where: { id: input.messageId },
          data: { deletedAt: new Date() },
        }),
        ctx.db.notification.deleteMany({
          where: {
            eventType: { in: [...CHAT_NOTIFICATION_EVENTS] },
            OR: [
              { causedObjects: { path: ["messageId"], equals: msg.id } },
              // Notifications created before messageId was recorded
              {
                causedById: msg.senderId,
                customLink: `/community?g=${msg.groupId}`,
                createdAt: { gte: msg.createdAt, lte: legacyWindowEnd },
                message: { endsWith: notificationPreview(msg.type, msg.content) },
              },
            ],
          },
        }),
      ]);
      return deleted;
    }),

  // Toggle pin on a message (admin/instructor or own message in CUSTOM groups)
  togglePin: protectedProcedure
    .input(z.object({ messageId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      const message = await ctx.db.message.findUnique({
        where: { id: input.messageId },
        include: { group: true },
      });
      if (!message) throw new TRPCError({ code: "NOT_FOUND" });

      const member = await ctx.db.groupMember.findUnique({
        where: { groupId_userId: { groupId: message.groupId, userId } },
      });
      if (!member) throw new TRPCError({ code: "FORBIDDEN" });
      if (member.role !== "ADMIN" && message.senderId !== userId) {
        throw new TRPCError({ code: "FORBIDDEN" });
      }

      const updated = await ctx.db.message.update({
        where: { id: input.messageId },
        data: { isPinned: !message.isPinned },
      });
      return { isPinned: updated.isPinned };
    }),

  // Get pinned messages for a group
  getPinnedMessages: protectedProcedure
    .input(z.object({ groupId: z.string() }))
    .query(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      const member = await ctx.db.groupMember.findUnique({
        where: { groupId_userId: { groupId: input.groupId, userId } },
      });
      if (!member) throw new TRPCError({ code: "FORBIDDEN" });

      return ctx.db.message.findMany({
        where: { groupId: input.groupId, isPinned: true, deletedAt: null },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: MAX_PINNED_MESSAGES,
        include: { sender: { select: { id: true, name: true, username: true, image: true } } },
      });
    }),

  // Get the chat group for a specific course (returns null if not found or not a member)
  getCourseGroup: protectedProcedure
    .input(z.object({ courseId: z.string() }))
    .query(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      const membership = await ctx.db.groupMember.findFirst({
        where: {
          userId,
          group: { courseId: input.courseId, type: "COURSE" },
        },
        select: { groupId: true },
      });
      return membership ? { groupId: membership.groupId } : null;
    }),

  // Toggle emoji reaction
  toggleReaction: protectedProcedure
    .input(z.object({ messageId: z.string(), emoji: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;

      const message = await ctx.db.message.findUnique({
        where: { id: input.messageId },
        select: { groupId: true },
      });
      if (!message) throw new TRPCError({ code: "NOT_FOUND" });

      const member = await ctx.db.groupMember.findUnique({
        where: { groupId_userId: { groupId: message.groupId, userId } },
      });
      if (!member) throw new TRPCError({ code: "FORBIDDEN" });

      const existing = await ctx.db.messageReaction.findUnique({
        where: { messageId_userId_emoji: { messageId: input.messageId, userId, emoji: input.emoji } },
      });
      if (existing) {
        await ctx.db.messageReaction.delete({ where: { id: existing.id } });
        return { action: "removed" };
      }
      await ctx.db.messageReaction.create({
        data: { messageId: input.messageId, userId, emoji: input.emoji },
      });
      return { action: "added" };
    }),

  // Mark group as read
  markRead: protectedProcedure
    .input(z.object({ groupId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      return ctx.db.groupMember.update({
        where: { groupId_userId: { groupId: input.groupId, userId } },
        data: { lastReadAt: new Date() },
      });
    }),

  // Get group info. `compact` leaves the members to `getMembers`, except in a DM.
  getGroupInfo: protectedProcedure
    .input(z.object({ groupId: z.string(), compact: z.boolean().default(false) }))
    .query(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      const member = await ctx.db.groupMember.findUnique({
        where: { groupId_userId: { groupId: input.groupId, userId } },
      });
      if (!member) throw new TRPCError({ code: "FORBIDDEN" });

      const [group, members, memberCount] = await Promise.all([
        ctx.db.chatGroup.findUnique({
          where: { id: input.groupId },
          include: {
            course: { select: { id: true, title: true, image: true } },
            createdBy: { select: { id: true, name: true, username: true, image: true } },
          },
        }),
        ctx.db.groupMember.findMany({
          where: {
            groupId: input.groupId,
            ...(input.compact ? { group: { type: "DIRECT" } } : {}),
          },
          include: {
            user: { select: { id: true, name: true, username: true, image: true, role: true } },
          },
        }),
        ctx.db.groupMember.count({ where: { groupId: input.groupId } }),
      ]);
      return group && { ...group, members, memberCount, memberRole: member.role };
    }),

  // Create a custom group
  createGroup: protectedProcedure
    .input(
      z.object({
        name: z.string().min(1).max(100),
        description: z.string().max(300).optional(),
        memberUserIds: z.array(z.string()).min(1).max(100),
        image: z.string().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      const allMemberIds = Array.from(new Set([userId, ...input.memberUserIds]));

      await requireUsersInOrganization(ctx, input.memberUserIds);

      const group = await ctx.db.chatGroup.create({
        data: {
          name: input.name,
          description: input.description,
          type: "CUSTOM",
          image: input.image,
          createdById: userId,
          organizationId: ctx.session.user.organizationId ?? undefined,
          members: {
            create: allMemberIds.map((uid) => ({
              userId: uid,
              role: uid === userId ? "ADMIN" : "MEMBER",
            })),
          },
        },
      });

      // System activity message
      await ctx.db.message.create({
        data: {
          groupId: group.id,
          senderId: userId,
          content: "Group created",
          type: "ACTIVITY",
          metadata: { event: "GROUP_CREATED" },
        },
      });

      return group;
    }),

  // Add members to a group
  addMembers: protectedProcedure
    .input(z.object({ groupId: z.string(), userIds: z.array(z.string()) }))
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      const member = await ctx.db.groupMember.findUnique({
        where: { groupId_userId: { groupId: input.groupId, userId } },
      });
      if (!member || member.role !== "ADMIN") throw new TRPCError({ code: "FORBIDDEN" });

      await requireUsersInOrganization(ctx, input.userIds);

      await ctx.db.groupMember.createMany({
        data: input.userIds.map((uid) => ({ groupId: input.groupId, userId: uid })),
        skipDuplicates: true,
      });

      // Activity message for member addition
      const addedUsers = await ctx.db.user.findMany({
        where: { id: { in: input.userIds } },
        select: { name: true },
      });
      if (addedUsers.length > 0) {
        const names = addedUsers.map((u) => u.name).join(", ");
        await ctx.db.message.create({
          data: {
            groupId: input.groupId,
            senderId: userId,
            content: `➕ ${names} ${addedUsers.length === 1 ? "was" : "were"} added to the group`,
            type: "ACTIVITY",
            metadata: { event: "MEMBERS_ADDED" },
          },
        });
      }

      return { added: input.userIds.length };
    }),

  // Count groups with unread messages (for sidebar badge)
  getUnreadCount: protectedProcedure.query(async ({ ctx }) => {
    const userId = ctx.session.user.id;
    const [row] = await ctx.db.$queryRaw<Array<{ count: number }>>`
      select count(*)::int as count from "GroupMember" gm
      where gm."userId" = ${userId} and exists (
        select 1 from "Message" m
        where m."groupId" = gm."groupId" and m."deletedAt" is null
          and m."senderId" <> ${userId}
          and (gm."lastReadAt" is null or m."createdAt" > gm."lastReadAt")
      )`;
    return { count: row?.count ?? 0 };
  }),

  // Create or get 1:1 DM group between two users
  createOrGetDM: protectedProcedure
    .input(z.object({ targetUserId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      if (userId === input.targetUserId) throw new TRPCError({ code: "BAD_REQUEST" });

      // Before the existing-DM lookup, so a DM created across tenants before
      // this check existed cannot still be reopened.
      await requireUserInOrganization(ctx, input.targetUserId);

      // Find existing DM between the two users
      const existing = await ctx.db.chatGroup.findFirst({
        where: {
          type: "DIRECT",
          AND: [
            { members: { some: { userId } } },
            { members: { some: { userId: input.targetUserId } } },
            { members: { every: { userId: { in: [userId, input.targetUserId] } } } },
          ],
        },
      });
      if (existing) return { groupId: existing.id };

      const group = await ctx.db.chatGroup.create({
        data: {
          name: `DM`,
          type: "DIRECT",
          createdById: userId,
          organizationId: ctx.session.user.organizationId ?? undefined,
          members: {
            create: [
              { userId, role: "MEMBER" },
              { userId: input.targetUserId, role: "MEMBER" },
            ],
          },
        },
      });

      return { groupId: group.id };
    }),

  // Search org users to add to group
  searchUsers: protectedProcedure
    .input(z.object({ query: z.string(), excludeGroupId: z.string().optional() }))
    .query(async ({ ctx, input }) => {
      const user = ctx.session.user;
      const hasQuery = input.query && input.query.length >= 2;
      if (!hasQuery && input.query && input.query.length > 0) return [];

      const users = await ctx.db.user.findMany({
        where: {
          AND: [organizationUserFilter(user)],
          id: { not: user.id },
          ...(hasQuery && {
            OR: [
              { name: { contains: input.query, mode: "insensitive" } },
              { username: { contains: input.query, mode: "insensitive" } },
            ],
          }),
        },
        select: { id: true, name: true, username: true, image: true, role: true },
        orderBy: { name: "asc" },
        take: hasQuery ? 15 : 50,
      });

      if (input.excludeGroupId) {
        const members = await ctx.db.groupMember.findMany({
          where: {
            groupId: input.excludeGroupId,
            group: { members: { some: { userId: user.id } } },
          },
          select: { userId: true },
        });
        const memberIds = new Set(members.map((m) => m.userId));
        return users.filter((u) => !memberIds.has(u.id));
      }

      return users;
    }),

  // Update group name/description (admin only, CUSTOM groups only)
  updateGroup: protectedProcedure
    .input(z.object({
      groupId: z.string(),
      name: z.string().min(1).max(100).optional(),
      description: z.string().max(300).optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      const member = await ctx.db.groupMember.findUnique({
        where: { groupId_userId: { groupId: input.groupId, userId } },
      });
      if (!member || member.role !== "ADMIN") throw new TRPCError({ code: "FORBIDDEN" });
      const group = await ctx.db.chatGroup.findUnique({
        where: { id: input.groupId },
        select: { type: true },
      });
      if (!group || group.type !== "CUSTOM") throw new TRPCError({ code: "FORBIDDEN", message: "Can only edit custom groups" });

      return ctx.db.chatGroup.update({
        where: { id: input.groupId },
        data: {
          ...(input.name !== undefined && { name: input.name }),
          ...(input.description !== undefined && { description: input.description }),
        },
      });
    }),

  // Update posting policy (admin only). Works for any group type — useful
  // for instructors to flip COURSE/MENTOR groups between announcement-only
  // and open-discussion modes.
  updatePostingPolicy: protectedProcedure
    .input(
      z.object({
        groupId: z.string(),
        postingPolicy: z.enum(["EVERYONE", "ADMINS_ONLY"]),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      const member = await ctx.db.groupMember.findUnique({
        where: { groupId_userId: { groupId: input.groupId, userId } },
      });
      if (!member || member.role !== "ADMIN")
        throw new TRPCError({ code: "FORBIDDEN" });
      return ctx.db.chatGroup.update({
        where: { id: input.groupId },
        data: { postingPolicy: input.postingPolicy as any },
      });
    }),

  // Leave a group (cannot leave COURSE or DIRECT groups)
  leaveGroup: protectedProcedure
    .input(z.object({ groupId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      const group = await ctx.db.chatGroup.findUnique({
        where: { id: input.groupId },
        select: { type: true },
      });
      if (!group) throw new TRPCError({ code: "NOT_FOUND" });
      if (group.type === "COURSE") throw new TRPCError({ code: "FORBIDDEN", message: "Cannot leave course groups" });
      if (group.type === "DIRECT") throw new TRPCError({ code: "FORBIDDEN", message: "Cannot leave DM conversations" });

      await ctx.db.groupMember.delete({
        where: { groupId_userId: { groupId: input.groupId, userId } },
      });
      return { left: true };
    }),

  // Remove a member from a CUSTOM group (admin only, cannot remove self)
  removeMember: protectedProcedure
    .input(z.object({ groupId: z.string(), targetUserId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      if (userId === input.targetUserId) throw new TRPCError({ code: "BAD_REQUEST", message: "Use leaveGroup to leave" });

      const [group, requester] = await Promise.all([
        ctx.db.chatGroup.findUnique({ where: { id: input.groupId }, select: { type: true } }),
        ctx.db.groupMember.findUnique({ where: { groupId_userId: { groupId: input.groupId, userId } } }),
      ]);

      if (!group) throw new TRPCError({ code: "NOT_FOUND" });
      if (group.type !== "CUSTOM") throw new TRPCError({ code: "FORBIDDEN" });
      if (!requester || requester.role !== "ADMIN") throw new TRPCError({ code: "FORBIDDEN" });

      const [targetUser] = await Promise.all([
        ctx.db.user.findUnique({ where: { id: input.targetUserId }, select: { name: true } }),
        ctx.db.groupMember.delete({
          where: { groupId_userId: { groupId: input.groupId, userId: input.targetUserId } },
        }),
      ]);

      if (targetUser) {
        await ctx.db.message.create({
          data: {
            groupId: input.groupId,
            senderId: userId,
            content: `➖ ${targetUser.name} was removed from the group`,
            type: "ACTIVITY",
            metadata: { event: "MEMBER_REMOVED" },
          },
        });
      }
      return { removed: true };
    }),

});
