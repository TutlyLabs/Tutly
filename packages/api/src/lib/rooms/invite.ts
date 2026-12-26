import { TRPCError } from "@trpc/server";

import type { Db } from "@tutly/db";

import type { RoomInvite } from "../../schemas/room";
import type { Me } from "./member";
import { ROOM_LIMITS } from "../../schemas/room";
import { firstNameOf } from "../share-key";
import { requireMember } from "./member";
import { isAhead } from "./read";
import { inRoom, requireSpace } from "./write";

/** The same words whatever the reason is, so nobody learns that a room exists. */
const linkIsOver = () =>
  new TRPCError({
    code: "NOT_FOUND",
    message: "This link does not work any more",
  });

async function behind(
  db: Pick<Db, "room">,
  { id, organizationId }: Me,
  key: string,
  now: Date,
) {
  const room = await db.room.findUnique({
    where: { shareKey: key },
    include: {
      group: {
        select: {
          name: true,
          organizationId: true,
          archivedAt: true,
          members: {
            orderBy: [{ joinedAt: "asc" }, { id: "asc" }],
            select: {
              userId: true,
              role: true,
              coming: true,
              user: { select: { id: true, name: true, image: true } },
            },
          },
        },
      },
    },
  });
  if (
    !room ||
    room.linkEndsAt <= now ||
    room.group.archivedAt ||
    !organizationId ||
    room.group.organizationId !== organizationId ||
    room.outIds.includes(id)
  )
    throw linkIsOver();
  return room;
}

export async function roomBehind(
  db: Db,
  me: Me,
  key: string,
  now = new Date(),
): Promise<RoomInvite> {
  const { groupId, group, purpose, startsAt } = await behind(db, me, key, now);
  const { members, name } = group;
  const own = members.find(({ userId }) => userId === me.id);
  const maker = members.find(({ role }) => role === "ADMIN") ?? members[0];
  return {
    id: groupId,
    name,
    purpose,
    startsAt: isAhead(startsAt, now) ? startsAt : null,
    by: firstNameOf(maker?.user.name ?? ""),
    people: members.map(({ user, coming }) => ({
      ...user,
      name: firstNameOf(user.name),
      coming,
    })),
    isMember: own !== undefined,
    coming: own?.coming ?? null,
    isFull: !own && members.length >= ROOM_LIMITS.people,
  };
}

/** "I am coming" from the link. The last seat goes to whoever asks first. */
export async function takeSeat(
  db: Db,
  me: Me,
  key: string,
  now = new Date(),
): Promise<{ id: string }> {
  const { groupId } = await behind(db, me, key, now);
  await inRoom(db, groupId, async (tx) => {
    const { group } = await behind(tx, me, key, now);
    if (group.members.some(({ userId }) => userId === me.id)) return;
    if (group.members.length >= ROOM_LIMITS.people)
      throw new TRPCError({
        code: "PRECONDITION_FAILED",
        message: "This room is full",
      });
    await requireSpace(tx, me.id);
    await tx.groupMember.create({
      data: { groupId, userId: me.id, coming: true },
    });
  });
  await answer(db, me, groupId, true);
  return { id: groupId };
}

export async function answer(
  db: Db,
  me: Me,
  roomId: string,
  coming: boolean,
): Promise<void> {
  const { id } = await requireMember(db, me.id, roomId);
  await db.groupMember.update({ where: { id }, data: { coming } });
}
