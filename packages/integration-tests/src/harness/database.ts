import { execFile } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";
import { promisify } from "node:util";
import pg from "pg";

const run = promisify(execFile);
const require = createRequire(import.meta.url);

const DB_PACKAGE = path.resolve(import.meta.dirname, "../../../db");
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);
const DATABASE_NAME = /^tutly_tests_p(\d+)_[a-z0-9]+$/;

export const DEFAULT_SERVER_URL =
  "postgresql://postgres:postgres@localhost:5432/postgres";

/** Throws unless the URL can only ever reach a Postgres on this machine. */
export function assertLocalServer(serverUrl: string): URL {
  const url = new URL(serverUrl);
  if (!LOCAL_HOSTS.has(url.hostname)) {
    throw new Error(
      `Integration tests only run against a local Postgres, not "${url.hostname}"`,
    );
  }
  // A `?host=` parameter would override the hostname checked above.
  if (url.search) {
    throw new Error("The test database URL must not carry query parameters");
  }
  return url;
}

export function assertTestDatabase(name: string) {
  if (!DATABASE_NAME.test(name)) {
    throw new Error(`Refusing to touch database "${name}"`);
  }
}

export function databaseUrl(serverUrl: string, name: string) {
  assertTestDatabase(name);
  const url = assertLocalServer(serverUrl);
  url.pathname = `/${name}`;
  return url.toString();
}

export const templateName = (pid: number) => `tutly_tests_p${pid}_template`;
export const workerName = (pid: number, worker: string) =>
  `tutly_tests_p${pid}_w${worker}`;

async function withServer<T>(
  serverUrl: string,
  action: (client: pg.Client) => Promise<T>,
) {
  const client = new pg.Client({
    connectionString: assertLocalServer(serverUrl).toString(),
  });
  await client.connect();
  try {
    return await action(client);
  } finally {
    await client.end();
  }
}

export async function createTemplate(serverUrl: string, pid: number) {
  const name = templateName(pid);
  const url = databaseUrl(serverUrl, name);
  await withServer(serverUrl, (client) =>
    client.query(`CREATE DATABASE "${name}"`),
  );
  await run(
    process.execPath,
    [require.resolve("prisma/build/index.js"), "db", "push"],
    { cwd: DB_PACKAGE, env: { ...process.env, DATABASE_URL: url } },
  );
}

export async function createWorkerDatabase(
  serverUrl: string,
  pid: number,
  worker: string,
) {
  const name = workerName(pid, worker);
  assertTestDatabase(name);
  await withServer(serverUrl, async (client) => {
    const existing = await client.query(
      "SELECT 1 FROM pg_database WHERE datname = $1",
      [name],
    );
    if (existing.rowCount === 0) {
      await client.query(
        `CREATE DATABASE "${name}" TEMPLATE "${templateName(pid)}"`,
      );
    }
  });
  return databaseUrl(serverUrl, name);
}

function isRunning(pid: number) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
}

/** Drops this run's databases, and any left behind by a run that was killed. */
export async function dropDatabases(serverUrl: string, pid: number) {
  await withServer(serverUrl, async (client) => {
    const { rows } = await client.query<{ datname: string }>(
      "SELECT datname FROM pg_database WHERE datname LIKE 'tutly\\_tests\\_p%'",
    );
    for (const { datname } of rows) {
      const owner = Number(DATABASE_NAME.exec(datname)?.[1]);
      if (!owner || (owner !== pid && isRunning(owner))) continue;
      await client.query(`DROP DATABASE IF EXISTS "${datname}" WITH (FORCE)`);
    }
  });
}
