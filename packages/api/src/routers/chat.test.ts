import { TRPCError } from "@trpc/server";
import { describe, expect, it, vi } from "vitest";

import type { SessionUser } from "@tutly/auth/session";

import type { SessionContext, TRPCContext } from "../trpc";
import { createCallerFactory } from "../trpc";
import { chatRouter } from "./chat";

vi.mock("@tutly/db", () => ({ db: {} }));

const MESSAGE = {
  id: "msg-1",
  groupId: "group-1",
  senderId: "user-1",
  content: "secret text",
  type: "TEXT",
  createdAt: new Date("2026-01-01T10:00:00Z"),
};

function makeDb(memberRole: "ADMIN" | "MEMBER" = "MEMBER") {
  const messageUpdate = vi.fn().mockResolvedValue({ ...MESSAGE, deletedAt: new Date() });
  const notificationDeleteMany = vi.fn().mockResolvedValue({ count: 1 });
  return {
    messageUpdate,
    notificationDeleteMany,
    db: {
      message: {
        findUnique: vi.fn().mockResolvedValue(MESSAGE),
        update: messageUpdate,
      },
      groupMember: {
        findUnique: vi.fn().mockResolvedValue({ role: memberRole }),
      },
      notification: { deleteMany: notificationDeleteMany },
      $transaction: vi.fn((ops: Promise<unknown>[]) => Promise.all(ops)),
    },
  };
}

function caller(userId: string, db: Record<string, unknown>) {
  const session = {
    user: { id: userId, role: "STUDENT", organizationId: "org-1" } as unknown as SessionUser,
    session: {},
  } as unknown as SessionContext;
  const ctx: TRPCContext = {
    db: db as unknown as TRPCContext["db"],
    session,
    token: null,
    source: "test",
    headers: new Headers(),
    authMethod: "session",
  };
  return createCallerFactory(chatRouter)(ctx);
}

describe("chat.deleteMessage", () => {
  it("removes notifications that reference the deleted message", async () => {
    const { db, messageUpdate, notificationDeleteMany } = makeDb();

    await caller("user-1", db).deleteMessage({ messageId: MESSAGE.id });

    expect(messageUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: MESSAGE.id } }),
    );
    expect(db.$transaction).toHaveBeenCalledTimes(1);
    const where = notificationDeleteMany.mock.calls[0]![0].where;
    expect(where.eventType).toEqual({ in: ["DIRECT_MESSAGE", "CHAT_MENTION"] });
    expect(where.OR).toContainEqual({
      causedObjects: { path: ["messageId"], equals: MESSAGE.id },
    });
    expect(where.OR).toContainEqual(
      expect.objectContaining({
        causedById: MESSAGE.senderId,
        customLink: `/community?g=${MESSAGE.groupId}`,
        message: { endsWith: MESSAGE.content },
      }),
    );
  });

  it("rejects deletes from members who did not send the message", async () => {
    const { db, messageUpdate, notificationDeleteMany } = makeDb();

    await expect(
      caller("user-2", db).deleteMessage({ messageId: MESSAGE.id }),
    ).rejects.toBeInstanceOf(TRPCError);
    expect(messageUpdate).not.toHaveBeenCalled();
    expect(notificationDeleteMany).not.toHaveBeenCalled();
  });
});

describe("chat.getMembers", () => {
  function membersDb(isMember: boolean) {
    const findMany = vi.fn().mockResolvedValue([]);
    return {
      findMany,
      db: {
        groupMember: {
          findUnique: vi.fn().mockResolvedValue(isMember ? { id: "gm-1" } : null),
          findMany,
        },
      },
    };
  }

  it("refuses people outside the group", async () => {
    const { db, findMany } = membersDb(false);
    await expect(
      caller("user-2", db).getMembers({ groupId: MESSAGE.groupId }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(findMany).not.toHaveBeenCalled();
  });

  it("reads one row past the page and continues after the cursor", async () => {
    const { db, findMany } = membersDb(true);
    await caller("user-1", db).getMembers({
      groupId: MESSAGE.groupId,
      cursor: "gm-9",
      limit: 20,
    });
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({ take: 21, cursor: { id: "gm-9" }, skip: 1 }),
    );
  });
});
