import { DeleteObjectCommand } from "@aws-sdk/client-s3";
import { z } from "zod";

import type { Db } from "@tutly/db";
import { Prisma } from "@tutly/db/client";
import { createLogger } from "@tutly/logger";

import { AWS_BUCKET_NAME, s3Client } from "../lib/s3";
import { defineJob } from "./define";

const logger = createLogger("api:files");

const DAY_MS = 86_400_000;
const KEPT_DAYS = 90;
const AT_ONCE = 1_000;
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

/** Only what looks like this can be found in a text. */
const canBeFound = (id: string) => new RegExp(`^${UUID}$`).test(id);

type Remove = (key: string) => Promise<unknown>;

const fromStorage: Remove = (key) =>
  s3Client.send(new DeleteObjectCommand({ Bucket: AWS_BUCKET_NAME, Key: key }));

/** A file is stored under an id of its own, which is what its address shows. */
const storedId = (internalName: string) =>
  internalName.split("_")[0]!.toLowerCase();

/** The database is asked for its columns, so a new one is never forgotten. */
const columnsWithText = (db: Db) =>
  db.$queryRaw<{ table: string; columns: string[] }[]>`
    select c.table_name::text as "table",
      array_agg(c.column_name::text) as "columns"
    from information_schema.columns c
    join information_schema.tables t using (table_schema, table_name)
    where c.table_schema = current_schema()
      and t.table_type = 'BASE TABLE'
      and c.table_name <> 'File'
      and c.data_type in ('text', 'character varying', 'json', 'jsonb', 'ARRAY')
    group by c.table_name`;

const quoted = (name: string) => `"${name.replace(/"/g, '""')}"`;

/** Which of the ids still stand anywhere: in a note, a message, a page. */
async function findUsed(db: Db, ids: string[]) {
  const used = new Set<string>();
  for (const { table, columns } of await columnsWithText(db)) {
    const words = columns.map((column) => `${quoted(column)}::text`);
    const found = await db.$queryRaw<{ id: string }[]>`
      select distinct lower(match[1]) as id
      from ${Prisma.raw(quoted(table))},
        regexp_matches(
          concat_ws(' ', ${Prisma.raw(words.join(", "))}),
          ${`(${UUID})`}, 'gi'
        ) as match
      where lower(match[1]) = any(${ids})`;
    found.forEach(({ id }) => used.add(id));
  }
  return used;
}

/** Removes for good what people deleted themselves 90 days ago. */
export async function removeDeletedFiles(
  db: Db,
  { now = new Date(), remove = fromStorage } = {},
) {
  const deleted = {
    isArchived: true,
    // What staff took away may still be needed.
    archivedById: { equals: db.file.fields.uploadedById },
    archivedAt: { lt: new Date(now.getTime() - KEPT_DAYS * DAY_MS) },
  };
  let removed = 0;
  let kept = 0;
  let after: string | undefined;
  for (;;) {
    const files = await db.file.findMany({
      where: { ...deleted, id: { gt: after } },
      select: { id: true, internalName: true, fileType: true },
      orderBy: { id: "asc" },
      take: AT_ONCE,
    });
    if (files.length === 0) break;
    after = files[files.length - 1]!.id;
    const used = await findUsed(
      db,
      files.flatMap(({ id, internalName }) => [
        id.toLowerCase(),
        storedId(internalName),
      ]),
    );
    for (const { id, internalName, fileType } of files) {
      const names = [id.toLowerCase(), storedId(internalName)];
      if (names.some((name) => !canBeFound(name) || used.has(name))) {
        kept++;
        continue;
      }
      // Without its object the row would be a file that cannot open.
      await remove(`${fileType}/${internalName}`);
      await db.file.deleteMany({ where: { ...deleted, id } });
      removed++;
    }
  }
  return { removed, kept };
}

export const removeFiles = defineJob({
  name: "files.remove",
  lane: "bulk",
  attempts: 3,
  backoffMs: 5 * 60_000,
  input: z.object({}),
  repeat: { pattern: "10 4 * * 0", timezone: "Asia/Kolkata" },

  async run(_, { db }) {
    if (process.env.REMOVE_DELETED_FILES !== "true") return null;
    const result = await removeDeletedFiles(db);
    logger.info(result, "removed deleted files");
    return result;
  },
});
