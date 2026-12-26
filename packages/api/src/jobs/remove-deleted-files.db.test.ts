import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import type { Db } from "@tutly/db";

import type { JobContext } from "./define";
import { removeDeletedFiles, removeFiles } from "./remove-deleted-files";

vi.mock("server-only", () => ({}));

vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

const url = process.env.TEST_DATABASE_URL;
const tag = randomUUID().slice(0, 8);
// Far in the past, so that no file of another test is old enough.
const now = new Date("2001-06-01T00:00:00Z");
const daysAgo = (days: number) => new Date(now.getTime() - days * 86_400_000);

describe.skipIf(!url && !process.env.CI)("files that were deleted", () => {
  let db: Db;
  let owner: string;
  let staff: string;
  const remove = vi.fn<(key: string) => Promise<void>>(() => Promise.resolve());

  const addFile = (name: string, change: object = {}) =>
    db.file.create({
      data: {
        name: `${name}-${tag}`,
        internalName: `${randomUUID()}_${Date.now()}.png`,
        fileType: "NOTES",
        isUploaded: true,
        uploadedById: owner,
        isArchived: true,
        archivedById: owner,
        archivedAt: daysAgo(91),
        ...change,
      },
    });
  const left = async () =>
    (
      await db.file.findMany({
        where: { name: { endsWith: tag } },
        select: { name: true },
      })
    )
      .map(({ name }) => name.replace(`-${tag}`, ""))
      .sort();

  beforeAll(async () => {
    vi.stubEnv("DATABASE_URL", url);
    ({ db } = await import("@tutly/db"));
    const add = async (name: string) => {
      const user = await db.user.create({
        data: {
          name,
          username: `${name}-${tag}`,
          email: `${name}-${tag}@example.com`,
        },
        select: { id: true },
      });
      return user.id;
    };
    owner = await add("owner");
    staff = await add("staff");
  });

  afterAll(async () => {
    const users = { email: { endsWith: `-${tag}@example.com` } };
    await db.file.deleteMany({ where: { name: { endsWith: tag } } });
    await db.notes.deleteMany({ where: { user: users } });
    await db.chatGroup.deleteMany({ where: { createdBy: users } });
    await db.user.deleteMany({ where: users });
    await db.$disconnect();
    vi.unstubAllEnvs();
  });

  it("stay while something uses them, and for 90 days", async () => {
    const gone = await addFile("gone");
    await addFile("not-deleted", {
      isArchived: false,
      archivedById: null,
      archivedAt: null,
    });
    await addFile("last-week", { archivedAt: daysAgo(7) });
    await addFile("taken-by-staff", { archivedById: staff });
    const picture = await addFile("picture-in-note");
    const pdf = await addFile("file-in-note");
    const sent = await addFile("in-message");
    await db.notes.create({
      data: {
        userId: owner,
        category: "CLASS",
        objectId: tag,
        descriptionJson: {
          type: "doc",
          content: [
            {
              type: "image",
              attrs: {
                src: `https://files.test/NOTES/${picture.internalName}`,
              },
            },
            { type: "paragraph", attrs: { noteFile: { fileId: pdf.id } } },
          ],
        },
      },
    });
    await db.chatGroup.create({
      data: {
        name: tag,
        type: "CUSTOM",
        createdById: owner,
        messages: {
          create: {
            senderId: owner,
            content: `![](https://files.test/NOTES/${sent.internalName})`,
          },
        },
      },
    });

    expect(await removeDeletedFiles(db, { now, remove })).toEqual({
      removed: 1,
      kept: 3,
    });
    expect(remove.mock.calls).toEqual([[`NOTES/${gone.internalName}`]]);
    expect(await left()).toEqual([
      "file-in-note",
      "in-message",
      "last-week",
      "not-deleted",
      "picture-in-note",
      "taken-by-staff",
    ]);
  });

  it("stay when their name is one that no search would find", async () => {
    await addFile("odd-id", { id: `old-${tag}` });
    await addFile("odd-name", { internalName: `holiday-${tag}.png` });
    remove.mockClear();
    await removeDeletedFiles(db, { now, remove });
    expect(remove).not.toHaveBeenCalled();
    expect(await left()).toEqual(
      expect.arrayContaining(["odd-id", "odd-name"]),
    );
  });

  it("stay in the list while the storage does not answer", async () => {
    await addFile("again");
    const down = () => Promise.reject(new Error("down"));
    await expect(removeDeletedFiles(db, { now, remove: down })).rejects.toThrow(
      "down",
    );
    expect(await left()).toContain("again");
  });

  it("are left alone until it is switched on", async () => {
    vi.stubEnv("REMOVE_DELETED_FILES", "");
    expect(await removeFiles.run({}, { db } as JobContext)).toBeNull();
    expect(await left()).toContain("again");
  });
});
