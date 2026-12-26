import { randomUUID } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { z } from "zod";

import type { Db } from "@tutly/db";
import { resolveUsername } from "@tutly/auth/usernames";
import { Prisma } from "@tutly/db/client";

import { NOTICE_KIND_NAMES, NOTICE_KINDS } from "../lib/notifications/kinds";
import { getQuietHours } from "../lib/notifications/quiet-hours";
import { wantsEvent, wantsOnPhone } from "../lib/notifications/recipients";
import {
  getSendingSettings,
  isInAudience,
  SENDABLE_EVENTS,
  setAudience,
  setSending,
} from "../lib/notifications/settings";
import { getReachablePhones, sendTestPush } from "../lib/push";
import {
  createTRPCRouter,
  protectedProcedure,
  superAdminProcedure,
} from "../trpc";

const eventSchema = z.enum(SENDABLE_EVENTS);
const channelSchema = z.enum(["NOTIFICATION", "PUSH"]);

async function describeSending(db: Db) {
  const { enabled, events, audience } = await getSendingSettings(db);
  const testUsers = await db.user.findMany({
    where: { id: { in: audience.testUserIds } },
    select: { id: true, name: true, username: true },
    orderBy: { username: "asc" },
  });
  return {
    enabled,
    events,
    everyone: audience.everyone,
    testUsers,
    phones: getReachablePhones(),
  };
}

export const notificationSettingsRouter = createTRPCRouter({
  /** The events this person can receive, with their own switches. */
  getMine: protectedProcedure.query(async ({ ctx }) => {
    const [{ enabled, events, audience }, user] = await Promise.all([
      getSendingSettings(ctx.db),
      ctx.db.user.findUniqueOrThrow({
        where: { id: ctx.session.user.id },
        select: { notificationsOff: true, phoneOff: true, quietHoursOff: true },
      }),
    ]);
    const { start, end } = getQuietHours();
    const quiet = { start, end, isOn: !user.quietHoursOff };
    const phones = Object.values(getReachablePhones()).includes(true);
    if (!enabled || !isInAudience(audience, ctx.session.user.id)) {
      return { phones, quiet, kinds: [], events: [] };
    }
    return {
      phones,
      /** Minutes after midnight in India. */
      quiet,
      /** What reaches the phone. Behind the bell stands everything. */
      kinds: NOTICE_KIND_NAMES.flatMap((kind) => {
        const own = NOTICE_KINDS[kind].filter((event) => events[event]);
        return own.length > 0
          ? [{ kind, isOn: own.some((event) => wantsOnPhone(user, event)) }]
          : [];
      }),
      events: SENDABLE_EVENTS.filter((event) => events[event]).map((event) => ({
        event,
        inApp: wantsEvent(user, event),
        push: wantsOnPhone(user, event),
      })),
    };
  }),

  /** Turning an event off in the app also keeps it off the phone. */
  setMine: protectedProcedure
    .input(
      z.object({
        event: eventSchema,
        channel: channelSchema,
        enabled: z.boolean(),
      }),
    )
    .mutation(async ({ ctx, input: { event, channel, enabled } }) => {
      const column =
        channel === "PUSH"
          ? Prisma.sql`"phoneOff"`
          : Prisma.sql`"notificationsOff"`;
      const without = Prisma.sql`array_remove(${column}, ${event}::"NotificationEvent")`;
      // One statement, so two switches changed at once do not undo each other.
      await ctx.db.$executeRaw`
        update "User" set ${column} = ${
          enabled
            ? without
            : Prisma.sql`array_append(${without}, ${event}::"NotificationEvent")`
        } where id = ${ctx.session.user.id}`;
      return { event, channel, enabled };
    }),

  /** One switch for everything of a kind, for the phone. */
  setKind: protectedProcedure
    .input(z.object({ kind: z.enum(NOTICE_KIND_NAMES), isOn: z.boolean() }))
    .mutation(async ({ ctx, input: { kind, isOn } }) => {
      const events = Prisma.sql`${[...NOTICE_KINDS[kind]]}::text[]::"NotificationEvent"[]`;
      const without = (column: Prisma.Sql) =>
        Prisma.sql`array(select unnest(${column}) except select unnest(${events}))`;
      const phoneOff = Prisma.sql`"phoneOff"`;
      const off = Prisma.sql`"notificationsOff"`;
      // Older apps can hide a kind completely. Turning it on shows it again.
      await ctx.db.$executeRaw`
        update "User" set
          "phoneOff" = ${
            isOn
              ? without(phoneOff)
              : Prisma.sql`${without(phoneOff)} || ${events}`
          },
          "notificationsOff" = ${isOn ? without(off) : off}
        where id = ${ctx.session.user.id}`;
      return { kind, isOn };
    }),

  setQuiet: protectedProcedure
    .input(z.object({ isOn: z.boolean() }))
    .mutation(async ({ ctx, input: { isOn } }) => {
      await ctx.db.user.update({
        where: { id: ctx.session.user.id },
        data: { quietHoursOff: !isOn },
        select: { id: true },
      });
      return { isOn };
    }),

  getSending: superAdminProcedure.query(({ ctx }) => describeSending(ctx.db)),

  /** Without `event` this is the switch for all notifications. */
  setSending: superAdminProcedure
    .input(z.object({ event: eventSchema.optional(), enabled: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      await setSending(ctx.db, input.event ?? null, input.enabled);
      return describeSending(ctx.db);
    }),

  /** Until this is set to everyone, only the test people are told anything. */
  setAudience: superAdminProcedure
    .input(
      z.object({
        everyone: z.boolean(),
        testUsernames: z.array(z.string().trim().min(1)).max(20),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const usernames = await Promise.all(
        input.testUsernames.map((typed) => resolveUsername(ctx.db, typed)),
      );
      const found = await ctx.db.user.findMany({
        where: { username: { in: usernames } },
        select: { id: true, username: true },
      });
      const unknown = usernames.filter(
        (username) => !found.some((user) => user.username === username),
      );
      if (unknown.length > 0) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: `No user is called ${unknown.join(", ")}`,
        });
      }
      await setAudience(ctx.db, {
        everyone: input.everyone,
        testUserIds: found.map((user) => user.id),
      });
      return describeSending(ctx.db);
    }),

  /** Rings the phones of a test person now, also at night. */
  sendTest: superAdminProcedure
    .input(z.object({ userId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const { audience } = await getSendingSettings(ctx.db);
      if (!audience.testUserIds.includes(input.userId)) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Add this person as a test person first",
        });
      }
      return sendTestPush(ctx.db, input.userId, {
        title: "Test notification",
        body: "Notifications reach this phone.",
        url: "/notifications",
        collapseId: randomUUID(),
      });
    }),
});
