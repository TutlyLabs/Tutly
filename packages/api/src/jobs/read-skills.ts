import { z } from "zod";

import { Prisma } from "@tutly/db/client";
import { createLogger } from "@tutly/logger";
import { readSandpackTemplate, readSubmission } from "@tutly/storage";

import { RUNS_IN_BROWSER, textsOf } from "../lib/profile/project";
import { skillsOf } from "../lib/profile/skills";
import { locatorFrom, locatorSelect } from "../lib/storage-locator";
import { defineJob } from "./define";

const logger = createLogger("api:skills");

const PER_RUN = 100;

/** Reads what one student's hand-ins are made with, for their profile. */
export const readSkills = defineJob({
  name: "profile.read-skills",
  lane: "bulk",
  attempts: 1,
  input: z.object({ username: z.string() }),
  run: async ({ username }, { db }) => {
    const unread = await db.submission.findMany({
      where: {
        status: "SUBMITTED",
        skills: { equals: Prisma.DbNull },
        enrolledUser: { username },
        assignment: { submissionMode: { in: RUNS_IN_BROWSER } },
      },
      select: {
        id: true,
        data: true,
        updatedAt: true,
        assignment: { select: locatorSelect },
      },
      orderBy: { submissionDate: "desc" },
      take: PER_RUN,
    });
    let read = 0;
    for (const { id, data, updatedAt, assignment } of unread) {
      try {
        const locator = locatorFrom(assignment);
        const [template, files] = await Promise.all([
          readSandpackTemplate(locator),
          readSubmission(locator, id),
        ]);
        await db.submission.updateMany({
          where: { id },
          data: {
            skills: skillsOf(files ?? textsOf(data), textsOf(template?.files)),
            updatedAt,
          },
        });
        read += 1;
      } catch (error) {
        logger.warn(
          { err: error, submissionId: id },
          "Could not read what a hand-in is made with",
        );
      }
    }
    return { found: unread.length, read };
  },
});
