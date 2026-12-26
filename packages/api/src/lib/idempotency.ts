import { createHash } from "node:crypto";
import { z } from "zod";

import type { Db } from "@tutly/db";

export type Transaction = Parameters<Parameters<Db["$transaction"]>[0]>[0];

/** Chosen by the client once per intended write and reused when it retries. */
export const idempotencyKeySchema = z.string().min(16).max(100).optional();

/**
 * A primary key derived from the client's key, so a repeated write hits the
 * unique constraint. The user is part of it: nobody can reach another's row.
 */
export function idempotentId(
  userId: string,
  operation: string,
  key: string,
): string {
  const hex = createHash("sha256")
    .update(JSON.stringify([userId, operation, key]))
    .digest("hex");
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    `8${hex.slice(13, 16)}`,
    `8${hex.slice(17, 20)}`,
    hex.slice(20, 32),
  ].join("-");
}

export function isUniqueViolation(error: unknown): boolean {
  return (
    error instanceof Error && "code" in error && String(error.code) === "P2002"
  );
}

/** Waits for a lock and keeps it until the transaction ends. */
export async function holdLock(tx: Transaction, lock: readonly string[]) {
  const name = JSON.stringify(lock);
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${name}, 0))`;
}

/**
 * Runs `work` in a transaction while no other caller holds the same lock, for
 * check-then-write steps that no unique constraint can express.
 */
export function withLock<T>(
  db: Db,
  lock: readonly string[],
  work: (tx: Transaction) => Promise<T>,
): Promise<T> {
  return db.$transaction(
    async (tx) => {
      await holdLock(tx, lock);
      return work(tx);
    },
    // Many students submit in the last minute; let them queue for a connection.
    { maxWait: 15_000, timeout: 15_000 },
  );
}
