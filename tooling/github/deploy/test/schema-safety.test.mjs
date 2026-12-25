import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { analyseMigration } from "../schema-safety.mjs";

const safe = {
  "no change": "-- This is an empty migration.",
  "new nullable column": `-- AlterTable\nALTER TABLE "Course" ADD COLUMN     "summary" TEXT;`,
  "new required column with a default": `ALTER TABLE "Course" ADD COLUMN "order" INTEGER NOT NULL DEFAULT 0,\nADD COLUMN "price" DECIMAL(10,2);`,
  "new table with its keys and indexes": `
    CREATE TABLE "Tag" ("id" TEXT NOT NULL, "name" TEXT NOT NULL, "courseId" TEXT NOT NULL, CONSTRAINT "Tag_pkey" PRIMARY KEY ("id"));
    CREATE UNIQUE INDEX "Tag_name_key" ON "Tag"("name");
    ALTER TABLE "Tag" ADD CONSTRAINT "Tag_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;`,
  "new optional relation": `
    ALTER TABLE "Class" ADD COLUMN "hostId" TEXT;
    ALTER TABLE "Class" ADD CONSTRAINT "Class_hostId_fkey" FOREIGN KEY ("hostId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;`,
  "new enum and enum value": `CREATE TYPE "Tone" AS ENUM ('A', 'B; C');\nALTER TYPE "Role" ADD VALUE 'GUEST';`,
  "index changes": `CREATE INDEX "Class_courseId_idx" ON "Class"("courseId");\nDROP INDEX "Class_old_idx";`,
  "new default": `ALTER TABLE "Course" ALTER COLUMN "isPublished" SET DEFAULT false;`,
};

const breaking = {
  "dropped column": `ALTER TABLE "Course" DROP COLUMN "summary";`,
  "dropped column hidden behind an added one": `ALTER TABLE "Course" ADD COLUMN "a" TEXT, DROP COLUMN "b";`,
  "dropped table": `DROP TABLE "Course";`,
  "required column without a default": `ALTER TABLE "Course" ADD COLUMN "code" TEXT NOT NULL;`,
  "column made required": `ALTER TABLE "Course" ALTER COLUMN "title" SET NOT NULL;`,
  "column made optional, which old code reads as null": `ALTER TABLE "Course" ALTER COLUMN "title" DROP NOT NULL;`,
  "changed type": `ALTER TABLE "Course" ALTER COLUMN "order" SET DATA TYPE BIGINT;`,
  "new unique rule on existing data": `CREATE UNIQUE INDEX "User_phone_key" ON "User"("phone");`,
  "new foreign key on an existing column": `ALTER TABLE "Class" ADD CONSTRAINT "x" FOREIGN KEY ("courseId") REFERENCES "Course"("id");`,
  "removed enum value": `CREATE TYPE "Role_new" AS ENUM ('A');\nALTER TYPE "Role" RENAME TO "Role_old";\nDROP TYPE "Role_old";`,
  "renamed table": `ALTER TABLE "Course" RENAME TO "Programme";`,
  "anything unknown": `VACUUM FULL;`,
};

describe("schema changes an older version can live with", () => {
  for (const [name, sql] of Object.entries(safe)) {
    it(name, () => assert.deepEqual(analyseMigration(sql).breaking, []));
  }
});

describe("schema changes that break an older version", () => {
  for (const [name, sql] of Object.entries(breaking)) {
    it(name, () => assert.equal(analyseMigration(sql).safe, false));
  }
});
