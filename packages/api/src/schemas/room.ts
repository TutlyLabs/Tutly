import { z } from "zod";

import { ROOM_SOUNDS } from "@tutly/utils/rooms";

import { idSchema } from "./common";

export const ROOM_LIMITS = {
  people: 8,
  /** Rooms of one person. */
  rooms: 20,
  name: 60,
  purpose: 80,
  message: 2000,
  /** Shown at once. */
  messages: 100,
  goalHours: 200,
} as const;

const HOUR_MS = 60 * 60_000;
/** The furthest a room can be planned ahead. */
const LATEST_MS = 60 * 24 * HOUR_MS;

export const roomInput = z.object({ roomId: idSchema });
export const roomKeySchema = z.string().min(1).max(80);
const nameSchema = z.string().trim().min(1, "Give it a name");
const minutes = z.number().int().min(1);

const meetingSchema = z.object({
  purpose: z.string().trim().max(ROOM_LIMITS.purpose).default(""),
  /** Without it they meet now. */
  startsAt: z
    .date()
    .refine((at) => at.getTime() < Date.now() + LATEST_MS, "Too far away")
    .nullable(),
});

export const makeRoomSchema = meetingSchema.extend({
  name: nameSchema.max(ROOM_LIMITS.name),
});
export type MakeRoom = z.infer<typeof makeRoomSchema>;
export const planRoomSchema = roomInput.extend(meetingSchema.shape);
export type PlanRoom = z.infer<typeof planRoomSchema>;
export const changeRoomSchema = roomInput.extend({
  name: nameSchema.max(ROOM_LIMITS.name).optional(),
  goalHours: minutes.max(ROOM_LIMITS.goalHours).optional(),
});
export type ChangeRoom = z.infer<typeof changeRoomSchema>;

export const startRoomSchema = roomInput.extend({
  minutes: minutes.max(120),
  rest: minutes.max(30),
});
export const roomSoundSchema = roomInput.extend({
  sound: z.enum(ROOM_SOUNDS).nullable(),
});
export const sayInRoomSchema = roomInput.extend({
  text: z.string().trim().min(1).max(ROOM_LIMITS.message),
});
export const reportPersonSchema = roomInput.extend({
  userId: idSchema,
  reason: z.string().trim().max(500).default(""),
});

export const SEATS = [
  /** The own timer runs. */
  "FOCUS",
  "BREAK",
  /** There, and what they do is not said. */
  "HERE",
  "AWAY",
] as const;

export const roomPersonSchema = z.object({
  id: z.string(),
  name: z.string(),
  image: z.string().nullable(),
  seat: z.enum(SEATS),
  /** What they started in this room, never anything else. */
  doing: z.string().nullable(),
  /** For the next time; `null` without an answer. */
  coming: z.boolean().nullable(),
});
export type RoomPerson = z.infer<typeof roomPersonSchema>;

/** Under 18 at night. */
const closedSchema = z.object({
  opensAt: z.date(),
  /** Without a birthday nobody knows, so it counts as younger. */
  isAgeKnown: z.boolean(),
});
export type RoomClosed = z.infer<typeof closedSchema>;

const meetingShape = {
  id: z.string(),
  name: z.string(),
  purpose: z.string(),
  startsAt: z.date().nullable(),
};

export const roomPageSchema = z.discriminatedUnion("isClosed", [
  closedSchema.extend({ isClosed: z.literal(true), name: z.string() }),
  z.object({
    isClosed: z.literal(false),
    ...meetingShape,
    /** The clock of the server, for a device whose clock is wrong. */
    now: z.date(),
    /** Changes the timer, and takes somebody out. */
    hostId: z.string(),
    isMaker: z.boolean(),
    timer: z
      .object({ startedAt: z.date(), endsAt: z.date(), restSec: z.number() })
      .nullable(),
    sound: z.object({ name: z.enum(ROOM_SOUNDS), at: z.date() }).nullable(),
    link: z.object({ key: z.string(), endsAt: z.date() }).nullable(),
    people: z.array(roomPersonSchema),
    /** Of all together, and never of one. */
    together: z.object({ minutes: z.number(), goalHours: z.number() }),
    doneTonight: z.number(),
  }),
]);
export type RoomPage = z.infer<typeof roomPageSchema>;

export const roomRowSchema = z.object({
  ...meetingShape,
  people: z.array(
    roomPersonSchema.pick({ id: true, name: true, image: true }).extend({
      isHere: z.boolean(),
    }),
  ),
  /** The one who made it, for an invitation. */
  maker: z.string(),
  coming: z.boolean().nullable(),
  endsAt: z.date().nullable(),
});
export type RoomRow = z.infer<typeof roomRowSchema>;

/** Somebody one can report, because both were in the room together. */
export const metPersonSchema = z.object({
  id: z.string(),
  name: z.string(),
  image: z.string().nullable(),
});

/** Not theirs any more, but what happened there can still be reported. */
export const pastRoomSchema = z.object({
  id: z.string(),
  name: z.string(),
  goneAt: z.date(),
  /** The host took them out. */
  isOut: z.boolean(),
});
export type PastRoom = z.infer<typeof pastRoomSchema>;

/** Behind the link, for somebody of the same college. */
export const roomInviteSchema = z.object({
  ...meetingShape,
  /** First names. */
  by: z.string(),
  people: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      image: z.string().nullable(),
      coming: z.boolean().nullable(),
    }),
  ),
  isMember: z.boolean(),
  coming: z.boolean().nullable(),
  isFull: z.boolean(),
});
export type RoomInvite = z.infer<typeof roomInviteSchema>;

export const roomMessageSchema = z.object({
  id: z.string(),
  by: z.string(),
  text: z.string(),
  at: z.date(),
  isDeleted: z.boolean(),
  likes: z.number(),
  isLiked: z.boolean(),
});
export type RoomMessage = z.infer<typeof roomMessageSchema>;
