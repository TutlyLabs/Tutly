import pg from "pg";
import { afterAll, beforeAll } from "vitest";

const LOCK = 7_310_225;

/**
 * A feature has one row for the whole database. Files that only switch it on for
 * their own courses can share it; one that stops it everywhere needs it alone.
 */
export function useFeatureSwitches(mode: "shared" | "alone") {
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  beforeAll(async () => {
    await client.connect();
    const lock = mode === "alone" ? "" : "_shared";
    await client.query(`select pg_advisory_lock${lock}(${LOCK})`);
  }, 180_000);
  afterAll(() => client.end());
}
