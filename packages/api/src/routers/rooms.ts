import { TRPCError } from "@trpc/server";
import { z } from "zod";

import type { Db } from "@tutly/db";
import { moduleEnabled } from "@tutly/auth/modules";

import type { News } from "../lib/rooms/live";
import { idempotencyKeySchema, idempotentId } from "../lib/idempotency";
import { ownerProcedure } from "../lib/owner-procedure";
import { like, messagesOf, say, unsay } from "../lib/rooms/chat";
import { answer, roomBehind, takeSeat } from "../lib/rooms/invite";
import { liveRooms } from "../lib/rooms/live";
import { requireMember } from "../lib/rooms/member";
import { roomPage, roomsOf } from "../lib/rooms/read";
import { reportPerson } from "../lib/rooms/report";
import { metIn, pastRooms } from "../lib/rooms/stays";
import {
  changeRoom,
  endRoom,
  getUp,
  leaveRoom,
  makeRoom,
  planRoom,
  renewLink,
  setSound,
  sitDown,
  startRoom,
  takeOut,
} from "../lib/rooms/write";
import { idSchema } from "../schemas/common";
import { okSchema } from "../schemas/engagement";
import {
  changeRoomSchema,
  makeRoomSchema,
  metPersonSchema,
  pastRoomSchema,
  planRoomSchema,
  reportPersonSchema,
  roomInput,
  roomInviteSchema,
  roomKeySchema,
  roomMessageSchema,
  roomPageSchema,
  roomRowSchema,
  roomSoundSchema,
  sayInRoomSchema,
  startRoomSchema,
} from "../schemas/room";
import { createTRPCRouter } from "../trpc";

/** Rooms are for students among themselves. Nobody of the staff has a way in. */
const roomProcedure = ownerProcedure.use(({ ctx, next }) => {
  const { role, organization } = ctx.session.user;
  if (role !== "STUDENT" || !moduleEnabled(organization, "rooms"))
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Rooms are not open for you",
    });
  return next();
});

/** Every open page of the room asks again. */
async function told(db: Db, roomId: string, news?: News) {
  await liveRooms(db).tell(roomId, news);
  return { ok: true as const };
}
const madeSchema = z.object({ id: z.string() });
const personInput = roomInput.extend({ userId: idSchema });
const messageInput = z.object({ messageId: idSchema });

/** Study rooms of friends. See docs/rooms.md. */
export const roomsRouter = createTRPCRouter({
  list: roomProcedure
    .output(z.array(roomRowSchema))
    .query(({ ctx }) => roomsOf(ctx.db, ctx.session.user.id)),

  get: roomProcedure
    .input(roomInput)
    .output(roomPageSchema)
    .query(({ ctx, input }) =>
      roomPage(ctx.db, ctx.session.user, input.roomId),
    ),

  make: roomProcedure
    .input(makeRoomSchema.extend({ idempotencyKey: idempotencyKeySchema }))
    .output(madeSchema.extend({ key: z.string() }))
    .mutation(({ ctx, input: { idempotencyKey: key, ...input } }) => {
      const { user } = ctx.session;
      const id = key && idempotentId(user.id, "rooms.make", key);
      return makeRoom(ctx.db, user, { ...input, id });
    }),

  /** The next time they meet. */
  plan: roomProcedure
    .input(planRoomSchema)
    .output(okSchema)
    .mutation(async ({ ctx, input }) => {
      await planRoom(ctx.db, ctx.session.user, input);
      return told(ctx.db, input.roomId);
    }),

  /** Makes the link work for another day. */
  renewLink: roomProcedure
    .input(roomInput)
    .output(z.object({ key: z.string(), endsAt: z.date() }))
    .mutation(async ({ ctx, input }) => {
      const link = await renewLink(ctx.db, ctx.session.user, input.roomId);
      await told(ctx.db, input.roomId);
      return link;
    }),

  change: roomProcedure
    .input(changeRoomSchema)
    .output(okSchema)
    .mutation(async ({ ctx, input }) => {
      await changeRoom(ctx.db, ctx.session.user, input);
      return told(ctx.db, input.roomId);
    }),

  /** What stands behind a link. */
  invite: roomProcedure
    .input(z.object({ key: roomKeySchema }))
    .output(roomInviteSchema)
    .query(({ ctx, input }) => roomBehind(ctx.db, ctx.session.user, input.key)),

  /** "I am coming", from the link. */
  take: roomProcedure
    .input(z.object({ key: roomKeySchema }))
    .output(madeSchema)
    .mutation(async ({ ctx, input }) => {
      const room = await takeSeat(ctx.db, ctx.session.user, input.key);
      await told(ctx.db, room.id);
      return room;
    }),

  answer: roomProcedure
    .input(roomInput.extend({ coming: z.boolean() }))
    .output(okSchema)
    .mutation(async ({ ctx, input }) => {
      await answer(ctx.db, ctx.session.user, input.roomId, input.coming);
      return told(ctx.db, input.roomId);
    }),

  sit: roomProcedure
    .input(roomInput)
    .output(okSchema)
    .mutation(async ({ ctx, input }) => {
      const { user } = ctx.session;
      const { isNew, left } = await sitDown(ctx.db, user, input.roomId);
      for (const roomId of isNew ? [input.roomId, ...left] : [])
        await told(ctx.db, roomId);
      return { ok: true as const };
    }),

  getUp: roomProcedure
    .input(roomInput)
    .output(okSchema)
    .mutation(async ({ ctx, input }) => {
      await getUp(ctx.db, ctx.session.user, input.roomId);
      return told(ctx.db, input.roomId);
    }),

  leave: roomProcedure
    .input(roomInput)
    .output(okSchema)
    .mutation(async ({ ctx, input }) => {
      await leaveRoom(ctx.db, ctx.session.user, input.roomId);
      return told(ctx.db, input.roomId);
    }),

  start: roomProcedure
    .input(startRoomSchema)
    .output(okSchema)
    .mutation(async ({ ctx, input }) => {
      await startRoom(ctx.db, ctx.session.user, input);
      return told(ctx.db, input.roomId);
    }),

  end: roomProcedure
    .input(roomInput)
    .output(okSchema)
    .mutation(async ({ ctx, input }) => {
      await endRoom(ctx.db, ctx.session.user, input.roomId);
      return told(ctx.db, input.roomId);
    }),

  setSound: roomProcedure
    .input(roomSoundSchema)
    .output(okSchema)
    .mutation(async ({ ctx, input }) => {
      await setSound(ctx.db, ctx.session.user, input.roomId, input.sound);
      return told(ctx.db, input.roomId);
    }),

  takeOut: roomProcedure
    .input(personInput)
    .output(okSchema)
    .mutation(async ({ ctx, input }) => {
      await takeOut(ctx.db, ctx.session.user, input.roomId, input.userId);
      return told(ctx.db, input.roomId);
    }),

  report: roomProcedure
    .input(reportPersonSchema)
    .output(z.object({ isNew: z.boolean() }))
    .mutation(({ ctx, input }) =>
      reportPerson(ctx.db, ctx.session.user, input),
    ),

  /** Whom one was in the room with, also after one of them has gone. */
  met: roomProcedure
    .input(roomInput)
    .output(z.array(metPersonSchema))
    .query(async ({ ctx, input }) => {
      const met = await metIn(ctx.db, ctx.session.user.id, input.roomId);
      if (met.length > 0) return met;
      // Alone in it, or a stranger.
      await requireMember(ctx.db, ctx.session.user.id, input.roomId);
      return [];
    }),

  /** Rooms one is no longer in, for a report. */
  past: roomProcedure
    .output(z.array(pastRoomSchema))
    .query(({ ctx }) => pastRooms(ctx.db, ctx.session.user.id)),

  /** Refused while the timer runs, like everything else about the chat. */
  messages: roomProcedure
    .input(roomInput)
    .output(z.array(roomMessageSchema))
    .query(({ ctx, input }) =>
      messagesOf(ctx.db, ctx.session.user, input.roomId),
    ),

  say: roomProcedure
    .input(sayInRoomSchema.extend({ idempotencyKey: idempotencyKeySchema }))
    .output(madeSchema)
    .mutation(async ({ ctx, input: { idempotencyKey: key, ...input } }) => {
      const said = await say(ctx.db, ctx.session.user, { ...input, key });
      await told(ctx.db, input.roomId, "chat");
      return said;
    }),

  like: roomProcedure
    .input(messageInput.extend({ on: z.boolean() }))
    .output(okSchema)
    .mutation(async ({ ctx, input }) => {
      const { messageId, on } = input;
      const roomId = await like(ctx.db, ctx.session.user, messageId, on);
      return told(ctx.db, roomId, "chat");
    }),

  unsay: roomProcedure
    .input(messageInput)
    .output(okSchema)
    .mutation(async ({ ctx, input }) => {
      const roomId = await unsay(ctx.db, ctx.session.user, input.messageId);
      return told(ctx.db, roomId, "chat");
    }),
});
