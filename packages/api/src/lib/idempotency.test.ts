import { TRPCError } from "@trpc/server";
import { describe, expect, it, vi } from "vitest";

import type { Db } from "@tutly/db";

import { createAttendanceOnce } from "./attendance-writes";
import { idempotentId } from "./idempotency";

describe("idempotentId", () => {
  const key = "0123456789abcdef";

  it("is stable and shaped like a UUID", () => {
    const id = idempotentId("user-1", "message:g1", key);
    expect(id).toBe(idempotentId("user-1", "message:g1", key));
    expect(id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });

  it("differs by user, operation and key", () => {
    const ids = [
      idempotentId("user-1", "message:g1", key),
      idempotentId("user-2", "message:g1", key),
      idempotentId("user-1", "message:g2", key),
      idempotentId("user-1", "message:g1", `${key}0`),
      idempotentId("user-1:message", "g1", key),
    ];
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("createAttendanceOnce", () => {
  const rows = [
    { classId: "c", username: "a", attendedDuration: 50, attended: true },
    { classId: "c", username: "b", attendedDuration: 10 },
  ];
  const stored = [
    { username: "a", attendedDuration: 50, attended: true },
    { username: "b", attendedDuration: 10, attended: false },
  ];
  const duplicate = Object.assign(new Error("unique"), { code: "P2002" });

  const dbWith = (existing: unknown[]) => {
    const attendance = {
      createMany: vi.fn().mockRejectedValue(duplicate),
      findMany: vi.fn().mockResolvedValue(existing),
    };
    return { attendance } as unknown as Db;
  };

  it("treats the same sheet sent twice as success", async () => {
    expect(await createAttendanceOnce(dbWith(stored), "c", rows)).toEqual({
      count: 2,
    });
  });

  it("refuses a different sheet for a class that has attendance", async () => {
    const changed = [{ ...stored[0], attendedDuration: 5 }, stored[1]];
    await expect(
      createAttendanceOnce(dbWith(changed), "c", rows),
    ).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("refuses a sheet that only partly matches", async () => {
    await expect(
      createAttendanceOnce(dbWith([stored[0]]), "c", rows),
    ).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("names the problem when a student is listed twice", async () => {
    await expect(
      createAttendanceOnce(dbWith([]), "c", [rows[0]!, rows[0]!]),
    ).rejects.toThrow(TRPCError);
  });
});
