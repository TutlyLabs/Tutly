import { TRPCError } from "@trpc/server";

import type { Db } from "@tutly/db";

import type { SetSection } from "../../schemas/course-people";

export const bySection = (a: string, b: string) =>
  a.localeCompare(b, "en", { numeric: true, sensitivity: "base" });

/**
 * Puts students of a course into a section. A line may be copied from a sheet:
 * whatever stands beside the roll number is passed over. Lines without a
 * student of this course come back, the others count.
 */
export async function setSection(
  db: Db,
  { courseId, section, lines }: SetSection,
) {
  const wordsOf = (line: string) => line.toLowerCase().split(/[\s,;]+/);
  const enrolments = await db.enrolledUsers.findMany({
    where: { courseId, user: { role: "STUDENT" } },
    select: { username: true, section: true },
  });
  const usernameOf = new Map(
    enrolments.map(({ username }) => [username.toLowerCase(), username]),
  );
  const found = new Set<string>();
  const unknown: string[] = [];
  for (const line of lines) {
    const own = wordsOf(line).flatMap((word) => usernameOf.get(word) ?? []);
    if (own.length === 0) unknown.push(line);
    for (const username of own) found.add(username);
  }
  if (found.size === 0) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "None of these roll numbers is in this course.",
    });
  }
  // "a" is the section "A" that is there already.
  const known = enrolments.find(
    (row) => row.section && section && bySection(row.section, section) === 0,
  )?.section;
  const name = known ?? section;
  await db.enrolledUsers.updateMany({
    where: { courseId, username: { in: [...found] } },
    data: { section: name },
  });
  return { section: name, changed: found.size, unknown };
}
