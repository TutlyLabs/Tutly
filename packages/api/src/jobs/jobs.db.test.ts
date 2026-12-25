import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import type { SessionUser } from "@tutly/auth/session";
import type { Db } from "@tutly/db";

import type { TRPCContext } from "../trpc";
import type { JobContext } from "./define";

vi.mock("server-only", () => ({}));

vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

const url = process.env.TEST_DATABASE_URL;
const tag = randomUUID().slice(0, 8);

describe.skipIf(!url && !process.env.CI)("jobs against a real database", () => {
  let db: Db;
  let context: JobContext;
  let organizationId: string;
  const ids: Record<string, string> = {};

  const addUser = async (name: string, role: "INSTRUCTOR" | "STUDENT") => {
    const user = await db.user.create({
      data: {
        name,
        username: `${name}-${tag}`,
        email: `${name}-${tag}@example.com`,
        role,
        organizationId,
      },
    });
    ids[name] = user.id;
  };

  beforeAll(async () => {
    vi.stubEnv("DATABASE_URL", url);
    vi.stubEnv("REDIS_URL", "");
    ({ db } = await import("@tutly/db"));
    context = {
      db,
      jobId: "test",
      attempt: 1,
      reportProgress: vi.fn(() => Promise.resolve()),
    };
    const organization = await db.organization.create({
      data: { name: tag, orgCode: tag },
    });
    organizationId = organization.id;
    await addUser("teacher", "INSTRUCTOR");
    await addUser("ann", "STUDENT");
    await addUser("bob", "STUDENT");
  });

  afterAll(async () => {
    const users = { email: { endsWith: `-${tag}@example.com` } };
    await db.notification.deleteMany({ where: { intendedFor: users } });
    await db.chatGroup.deleteMany({ where: { createdBy: users } });
    await db.user.deleteMany({ where: users });
    await db.organization.delete({ where: { id: organizationId } });
    await db.$disconnect();
    vi.unstubAllEnvs();
  });

  describe("users.import", () => {
    const row = (n: number, overrides = {}) => ({
      name: `New ${n}`,
      username: `new${n}-${tag}`,
      email: `new${n}-${tag}@example.com`,
      password: "Passw0rd!",
      role: "STUDENT" as const,
      ...overrides,
    });

    it("imports good rows, names bad ones, and can run twice", async () => {
      const { importUsers } = await import("./import-users");
      const rows = [
        ...Array.from({ length: 11 }, (_, i) => row(i + 1)),
        row(12, { username: `ann-${tag}` }),
        row(13, { role: "ADMIN" as const }),
      ];
      const input = { actorId: ids.teacher!, rows };

      const first = await importUsers.run(input, context);
      expect(first.imported).toBe(11);
      expect(first.failed.map((f) => f.row)).toEqual([12, 13]);
      expect(first.failed[1]?.message).toBe("You cannot assign this role");
      expect(context.reportProgress).toHaveBeenLastCalledWith({
        done: 13,
        total: 13,
      });

      const countNew = () =>
        db.user.count({
          where: {
            email: { startsWith: "new", endsWith: `-${tag}@example.com` },
          },
        });
      expect(await countNew()).toBe(11);
      expect((await importUsers.run(input, context)).imported).toBe(11);
      expect(await countNew()).toBe(11);
    }, 60_000);

    it("does not let a bad row fail the rows next to it", async () => {
      const { importUsers } = await import("./import-users");
      const rows = Array.from({ length: 10 }, (_, i) => row(40 + i));
      // Without a password it fails while the others are still being hashed.
      rows[2] = row(42, { username: `ann-${tag}`, password: undefined });

      const result = await importUsers.run(
        { actorId: ids.teacher!, rows },
        context,
      );
      expect(result.failed.map((f) => f.row)).toEqual([3]);
      expect(result.imported).toBe(9);
    }, 60_000);

    it("uses the rights the importing person has when it runs", async () => {
      const { importUsers } = await import("./import-users");
      const run = () =>
        importUsers.run({ actorId: ids.teacher!, rows: [row(20)] }, context);

      await db.user.update({
        where: { id: ids.teacher },
        data: { disabledAt: new Date() },
      });
      await expect(run()).rejects.toThrow("not available");
      await db.user.update({
        where: { id: ids.teacher },
        data: { disabledAt: null },
      });
      expect((await run()).imported).toBe(1);
    }, 30_000);

    it("can be started and followed by staff only", async () => {
      const { createCaller } = await import("../root");
      const as = async (name: string) => {
        const user = await db.user.findUniqueOrThrow({
          where: { id: ids[name] },
          include: { organization: true, adminForCourses: true },
        });
        return createCaller({
          db,
          session: { user: user as SessionUser, session: null },
          token: null,
          source: "test",
          headers: new Headers(),
          authMethod: "session",
        } satisfies TRPCContext);
      };
      const teacher = await as("teacher");
      const { id } = await teacher.userImports.start({ rows: [row(30)] });
      await vi.waitFor(
        async () => {
          expect(await teacher.userImports.status({ id })).toEqual({
            state: "completed",
            result: { imported: 1, failed: [] },
          });
        },
        { timeout: 20_000, interval: 200 },
      );

      const student = await as("ann");
      await expect(
        student.userImports.start({ rows: [row(31)] }),
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
      await expect(student.userImports.status({ id })).rejects.toMatchObject({
        code: "FORBIDDEN",
      });
    }, 30_000);
  });

  describe("chat.notify", () => {
    const send = async (type: "DIRECT" | "CUSTOM", content: string) => {
      const group = await db.chatGroup.create({
        data: {
          name: tag,
          type,
          createdById: ids.ann!,
          members: { create: [{ userId: ids.ann! }, { userId: ids.bob! }] },
          messages: { create: { senderId: ids.ann!, content } },
        },
        include: { messages: true },
      });
      return group.messages[0]!.id;
    };
    const about = (messageId: string) =>
      db.notification.findMany({
        where: { causedObjects: { path: ["messageId"], equals: messageId } },
      });

    it("notifies the other person once, however often it runs", async () => {
      const { notifyChatMessage } = await import("./notify-chat-message");
      const messageId = await send("DIRECT", "hello");
      await notifyChatMessage.run({ messageId }, context);
      await notifyChatMessage.run({ messageId }, context);
      expect(await about(messageId)).toMatchObject([
        {
          intendedForId: ids.bob,
          eventType: "DIRECT_MESSAGE",
          message: "ann: hello",
        },
      ]);
    });

    it("notifies only people who are mentioned in a group", async () => {
      const { notifyChatMessage } = await import("./notify-chat-message");
      const nobody = await send("CUSTOM", "hello @someone");
      await notifyChatMessage.run({ messageId: nobody }, context);
      expect(await about(nobody)).toEqual([]);
    });

    it("says nothing about a deleted message", async () => {
      const { notifyChatMessage } = await import("./notify-chat-message");
      const messageId = await send("DIRECT", "oops");
      await db.message.update({
        where: { id: messageId },
        data: { deletedAt: new Date() },
      });
      await notifyChatMessage.run({ messageId }, context);
      expect(await about(messageId)).toEqual([]);
    });
  });
});
