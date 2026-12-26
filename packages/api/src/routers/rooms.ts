import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { moduleEnabled } from "@tutly/auth/modules";

import { idempotencyKeySchema, idempotentId } from "../lib/idempotency";
import { ownerProcedure } from "../lib/owner-procedure";
import { like, messagesOf, say, unsay } from "../lib/rooms/chat";
import { answer, roomBehind, takeSeat } from "../lib/rooms/invite";
import { roomPage, roomsOf } from "../lib/rooms/read";
import { reportPerson } from "../lib/rooms/report";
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

const ok = { ok: true as const };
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
    .output(madeSchema)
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
      return ok;
    }),

  /** Makes the link work for another day. */
  renewLink: roomProcedure
    .input(roomInput)
    .output(z.object({ key: z.string(), endsAt: z.date() }))
    .mutation(({ ctx, input }) =>
      renewLink(ctx.db, ctx.session.user, input.roomId),
    ),

  change: roomProcedure
    .input(changeRoomSchema)
    .output(okSchema)
    .mutation(async ({ ctx, input }) => {
      await changeRoom(ctx.db, ctx.session.user, input);
      return ok;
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
    .mutation(({ ctx, input }) =>
      takeSeat(ctx.db, ctx.session.user, input.key),
    ),

  answer: roomProcedure
    .input(roomInput.extend({ coming: z.boolean() }))
    .output(okSchema)
    .mutation(async ({ ctx, input }) => {
      await answer(ctx.db, ctx.session.user, input.roomId, input.coming);
      return ok;
    }),

  sit: roomProcedure
    .input(roomInput)
    .output(okSchema)
    .mutation(async ({ ctx, input }) => {
      await sitDown(ctx.db, ctx.session.user, input.roomId);
      return ok;
    }),

  getUp: roomProcedure
    .input(roomInput)
    .output(okSchema)
    .mutation(async ({ ctx, input }) => {
      await getUp(ctx.db, ctx.session.user, input.roomId);
      return ok;
    }),

  leave: roomProcedure
    .input(roomInput)
    .output(okSchema)
    .mutation(async ({ ctx, input }) => {
      await leaveRoom(ctx.db, ctx.session.user, input.roomId);
      return ok;
    }),

  start: roomProcedure
    .input(startRoomSchema)
    .output(okSchema)
    .mutation(async ({ ctx, input }) => {
      await startRoom(ctx.db, ctx.session.user, input);
      return ok;
    }),

  end: roomProcedure
    .input(roomInput)
    .output(okSchema)
    .mutation(async ({ ctx, input }) => {
      await endRoom(ctx.db, ctx.session.user, input.roomId);
      return ok;
    }),

  setSound: roomProcedure
    .input(roomSoundSchema)
    .output(okSchema)
    .mutation(async ({ ctx, input }) => {
      await setSound(ctx.db, ctx.session.user, input.roomId, input.sound);
      return ok;
    }),

  takeOut: roomProcedure
    .input(personInput)
    .output(okSchema)
    .mutation(async ({ ctx, input }) => {
      await takeOut(ctx.db, ctx.session.user, input.roomId, input.userId);
      return ok;
    }),

  report: roomProcedure
    .input(reportPersonSchema)
    .output(z.object({ isNew: z.boolean() }))
    .mutation(({ ctx, input }) =>
      reportPerson(ctx.db, ctx.session.user, input),
    ),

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
    .mutation(({ ctx, input: { idempotencyKey: key, ...input } }) =>
      say(ctx.db, ctx.session.user, { ...input, key }),
    ),

  like: roomProcedure
    .input(messageInput.extend({ on: z.boolean() }))
    .output(okSchema)
    .mutation(async ({ ctx, input }) => {
      await like(ctx.db, ctx.session.user, input.messageId, input.on);
      return ok;
    }),

  unsay: roomProcedure
    .input(messageInput)
    .output(okSchema)
    .mutation(async ({ ctx, input }) => {
      await unsay(ctx.db, ctx.session.user, input.messageId);
      return ok;
    }),
});
