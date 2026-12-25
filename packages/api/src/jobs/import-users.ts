import { setTimeout as sleep } from "node:timers/promises";
import { TRPCError } from "@trpc/server";
import { z } from "zod";

import type { Db } from "@tutly/db";
import { enrichSession } from "@tutly/auth/enrich-session";

import { defineJob, PermanentJobError } from "./define";

const STEP = 10;
const MAX_ROWS = 5_000;

export const importedUserSchema = z.object({
  name: z.string(),
  username: z.string(),
  email: z.string(),
  password: z.string().optional(),
  role: z.enum(["STUDENT", "MENTOR", "INSTRUCTOR", "ADMIN", "SUPER_ADMIN"]),
});
export const importedUsersSchema = z
  .array(importedUserSchema)
  .min(1)
  .max(MAX_ROWS);

export interface ImportResult {
  imported: number;
  failed: Array<{ row: number; email: string; message: string }>;
}

/** The API as the person who started the import, with their rights as of now. */
async function callerFor(db: Db, userId: string) {
  // The router reaches this file, so a static import would be circular.
  const { createCaller } = await import("../root");
  const { user } = await enrichSession({
    db,
    user: { id: userId } as Parameters<typeof enrichSession>[0]["user"],
    session: {} as Parameters<typeof enrichSession>[0]["session"],
    touchLastSeen: false,
  });
  if (!user) {
    throw new PermanentJobError("the importing account is not available");
  }
  return createCaller({
    db,
    session: { user, session: null },
    token: null,
    source: "job",
    headers: new Headers(),
    authMethod: "session",
    internal: true,
  });
}

const messageOf = (error: unknown) =>
  error instanceof TRPCError && error.code !== "INTERNAL_SERVER_ERROR"
    ? error.message
    : "This row could not be imported";

/**
 * Rows go through `users.bulkUpsert`, which finds people by email, so running
 * the import again updates them instead of creating them twice.
 */
export const importUsers = defineJob({
  name: "users.import",
  lane: "bulk",
  sensitive: true,
  attempts: 3,
  input: z.object({ actorId: z.string(), rows: importedUsersSchema }),

  async run({ actorId, rows }, { db, reportProgress }): Promise<ImportResult> {
    const api = await callerFor(db, actorId);
    const result: ImportResult = { imported: 0, failed: [] };

    let stepStartedAt = Date.now();
    for (const [i, row] of rows.entries()) {
      // One at a time: a failing call leaves the rest of its rows running.
      try {
        await api.users.bulkUpsert([row]);
        result.imported += 1;
      } catch (error) {
        result.failed.push({
          row: i + 1,
          email: row.email,
          message: messageOf(error),
        });
      }

      const done = i + 1;
      if (done % STEP === 0 || done === rows.length) {
        await reportProgress({ done, total: rows.length });
        // Password hashing needs the CPU that requests also run on. Use half.
        await sleep(Math.min(Date.now() - stepStartedAt, 2_000));
        stepStartedAt = Date.now();
      }
    }
    return result;
  },
});
