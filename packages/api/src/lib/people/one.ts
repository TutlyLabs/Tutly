import { TRPCError } from "@trpc/server";

import type { Db } from "@tutly/db";

import type { OnePerson, SavePerson } from "../../schemas/people";
import { PEOPLE_ROLES } from "../../schemas/people";
import { attendanceHistory } from "../attendance-history";
import { PERSON } from "../home/own-course";
import {
  claimIdentities,
  setTemporaryPassword,
  storingIdentity,
} from "../user-management";
import { isUsername, USERNAME_RULE } from "./check-list";

/** Somebody else's college, or an admin: not there for the caller. */
export async function findPerson(
  db: Db,
  organizationId: string | null,
  who: { id: string } | { username: string },
) {
  const user = await db.user.findUnique({
    where: who,
    select: {
      ...PERSON,
      email: true,
      mobile: true,
      role: true,
      lastSeen: true,
      disabledAt: true,
      organizationId: true,
      oneTimePasswordUntil: true,
      accounts: { select: { id: true }, take: 1 },
    },
  });
  const role = PEOPLE_ROLES.find((one) => one === user?.role);
  if (
    !user ||
    !role ||
    !organizationId ||
    user.organizationId !== organizationId
  ) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Person not found" });
  }
  return { ...user, role };
}

type Found = Awaited<ReturnType<typeof findPerson>>;

export async function onePerson(
  db: Db,
  { id, username, name, image, ...user }: Found,
  now = new Date(),
): Promise<OnePerson> {
  const enrolments = await db.enrolledUsers.findMany({
    where: { username, courseId: { not: null } },
    select: {
      startDate: true,
      course: { select: { id: true, title: true } },
      mentor: { select: PERSON },
    },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
  });
  // Somebody can be in a course twice, then the enrolment with a mentor counts.
  const byCourse = new Map<string, (typeof enrolments)[number]>();
  for (const row of enrolments) {
    const known = byCourse.get(row.course!.id);
    if (!known || (!known.mentor && row.mentor)) {
      byCourse.set(row.course!.id, row);
    }
  }
  const isStudent = user.role === "STUDENT";
  const courses = await Promise.all(
    [...byCourse.values()].map(async ({ course, mentor, startDate }) => {
      const { id: courseId } = course!;
      const inCourse = {
        attachmentType: "ASSIGNMENT" as const,
        OR: [{ courseId }, { courseId: null, class: { courseId } }],
      };
      const [[history], handedIn, work] = isStudent
        ? await Promise.all([
            attendanceHistory(db, {
              courseId,
              usernames: [username],
              until: now,
            }),
            db.attachment.count({
              where: {
                ...inCourse,
                submissions: {
                  some: { status: "SUBMITTED", enrolledUser: { username } },
                },
              },
            }),
            db.attachment.count({ where: inCourse }),
          ])
        : [[], 0, 0];
      return {
        ...course!,
        mentor,
        since: startDate,
        attended: history?.attended ?? 0,
        held: history?.held ?? 0,
        handedIn,
        work,
      };
    }),
  );
  return {
    person: { id, username, name, image },
    email: user.email,
    mobile: user.mobile,
    role: user.role,
    lastHere: user.lastSeen,
    isDisabled: user.disabledAt !== null,
    password: user.oneTimePasswordUntil
      ? "temporary"
      : user.accounts.length > 0
        ? "own"
        : "none",
    courses,
  };
}

export async function savePerson(db: Db, before: Found, person: SavePerson) {
  const [username] = await claimIdentities(db, [person]);
  if (username !== before.username && !isUsername(username!)) {
    throw new TRPCError({ code: "BAD_REQUEST", message: USERNAME_RULE });
  }
  return storingIdentity(
    db.user.update({
      where: { id: person.id },
      data: {
        name: person.name,
        username,
        email: person.email,
        role: person.role,
      },
      select: PERSON,
    }),
  );
}

/** For somebody who forgot the own one. Every open session ends. */
export async function newFirstPassword(db: Db, userId: string) {
  const password = await setTemporaryPassword(db, userId);
  await db.session.deleteMany({ where: { userId } });
  return password;
}
