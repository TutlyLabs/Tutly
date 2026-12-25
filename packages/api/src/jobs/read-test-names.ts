import { z } from "zod";

import { Prisma } from "@tutly/db/client";
import { createLogger } from "@tutly/logger";
import { readSandpackTemplate } from "@tutly/storage";

import type { SandpackTemplate } from "../lib/template-policy";
import { locatorFrom, locatorSelect } from "../lib/storage-locator";
import { testNamesOf } from "../lib/test-names";
import { defineJob } from "./define";

const logger = createLogger("api:test-names");

const PER_RUN = 500;

/** Assignments whose template was saved before the names were kept. */
export const readMissingTestNames = defineJob({
  name: "assignments.read-test-names",
  lane: "bulk",
  attempts: 1,
  input: z.object({}),
  repeat: { pattern: "30 2 * * *", timezone: "Asia/Kolkata" },
  run: async (_input, { db }) => {
    const unread = {
      attachmentType: "ASSIGNMENT" as const,
      submissionMode: "SANDBOX" as const,
      testNames: { equals: Prisma.DbNull },
    };
    const assignments = await db.attachment.findMany({
      where: unread,
      select: { ...locatorSelect, updatedAt: true },
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      take: PER_RUN,
    });
    let read = 0;
    for (const assignment of assignments) {
      try {
        const template = await readSandpackTemplate(locatorFrom(assignment));
        await db.attachment.updateMany({
          where: { ...unread, id: assignment.id },
          data: {
            testNames: testNamesOf((template ?? {}) as SandpackTemplate),
            updatedAt: assignment.updatedAt,
          },
        });
        read += 1;
      } catch (error) {
        logger.warn(
          { err: error, assignmentId: assignment.id },
          "Could not read the tests of an assignment",
        );
      }
    }
    return { found: assignments.length, read };
  },
});
