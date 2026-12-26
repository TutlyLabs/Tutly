import { TRPCError } from "@trpc/server";

import type { Db } from "@tutly/db";
import type { Prisma } from "@tutly/db/client";

import type {
  AddPeople,
  CourseMentors,
  GiveMentors,
  Outsiders,
  OutsidersInput,
} from "../../schemas/course-people";
import { PERSON } from "../home/own-course";
import { unmarkedByMentor } from "../home/people";
import { mentorsOf } from "./read";

const SHOWN = 50;

type Tx = Prisma.TransactionClient;

async function joinChat(tx: Tx, courseId: string, userIds: string[]) {
  const group = await tx.chatGroup.findFirst({
    where: { courseId, type: "COURSE" },
    select: { id: true },
  });
  if (!group) return;
  await tx.groupMember.createMany({
    data: userIds.map((userId) => ({ groupId: group.id, userId })),
    skipDuplicates: true,
  });
}

export async function courseMentors(
  db: Db,
  courseId: string,
  now = new Date(),
): Promise<CourseMentors> {
  const [mentors, piles] = await Promise.all([
    mentorsOf(db, courseId),
    unmarkedByMentor(db, [courseId], now),
  ]);
  const seen = await db.user.findMany({
    where: { id: { in: mentors.map(({ person }) => person.id) } },
    select: { id: true, lastSeen: true },
  });
  const lastSeenOf = new Map(seen.map(({ id, lastSeen }) => [id, lastSeen]));
  const toMarkOf = new Map(
    piles.map(({ mentorUsername, toMark }) => [mentorUsername, toMark]),
  );
  return mentors.map((mentor) => ({
    ...mentor,
    toMark: toMarkOf.get(mentor.person.username) ?? 0,
    lastHere: lastSeenOf.get(mentor.person.id) ?? null,
  }));
}

/** People of the college who are not in the course yet. */
export async function outsiders(
  db: Db,
  college: Prisma.UserWhereInput,
  { courseId, role, search }: OutsidersInput,
): Promise<Outsiders> {
  const text = { contains: search, mode: "insensitive" } as const;
  const where: Prisma.UserWhereInput = {
    AND: [
      college,
      { role, disabledAt: null, enrolledUsers: { none: { courseId } } },
      ...(search ? [{ OR: [{ name: text }, { username: text }] }] : []),
    ],
  };
  const [items, total] = await Promise.all([
    db.user.findMany({
      where,
      select: PERSON,
      orderBy: [{ name: "asc" }, { username: "asc" }],
      take: SHOWN,
    }),
    db.user.count({ where }),
  ]);
  return { items, total };
}

/** Whoever is in the course already stays as they are. */
export async function addPeople(
  db: Db,
  college: Prisma.UserWhereInput,
  causedById: string,
  { courseId, usernames }: AddPeople,
) {
  const users = await db.user.findMany({
    where: {
      AND: [
        college,
        {
          username: { in: usernames },
          role: { in: ["STUDENT", "MENTOR", "INSTRUCTOR"] },
          disabledAt: null,
        },
      ],
    },
    select: {
      id: true,
      username: true,
      enrolledUsers: { where: { courseId }, select: { id: true }, take: 1 },
    },
  });
  if (users.length < new Set(usernames).size) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Person not found" });
  }
  const added = users.filter(({ enrolledUsers }) => enrolledUsers.length === 0);
  if (added.length === 0) return { added: 0, usernames: [] };
  await db.$transaction(async (tx) => {
    const enrolments = await tx.enrolledUsers.createManyAndReturn({
      data: added.map(({ username }) => ({ courseId, username })),
      select: { id: true },
    });
    await tx.events.createMany({
      data: enrolments.map(({ id }) => ({
        eventCategory: "STUDENT_ENROLLMENT_IN_COURSE" as const,
        causedById,
        eventCategoryDataId: id,
      })),
    });
    await joinChat(
      tx,
      courseId,
      added.map(({ id }) => id),
    );
  });
  return {
    added: added.length,
    usernames: added.map(({ username }) => username),
  };
}

/** Everybody has to be in the course already, the mentors as well. */
export async function giveMentors(db: Db, { courseId, groups }: GiveMentors) {
  const usernames = groups.flatMap((group) => group.usernames);
  const mentorNames = groups.flatMap((group) => group.mentorUsername ?? []);
  const rows = await db.enrolledUsers.findMany({
    where: { courseId, username: { in: [...usernames, ...mentorNames] } },
    select: {
      id: true,
      username: true,
      mentorUsername: true,
      user: { select: { id: true, name: true, role: true } },
    },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  const rowsOf = new Map<string, typeof rows>();
  for (const row of rows) {
    rowsOf.set(row.username, [...(rowsOf.get(row.username) ?? []), row]);
  }
  const isHere = (role: string) => (username: string) =>
    rowsOf.get(username)?.[0]?.user.role === role;
  if (
    !usernames.every(isHere("STUDENT")) ||
    !mentorNames.every(isHere("MENTOR"))
  ) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Not in this course" });
  }

  const changes = groups.map((group) => ({
    mentorUsername: group.mentorUsername,
    ids: group.usernames.map((username) => {
      const own = rowsOf.get(username)!;
      // The mentor that every page shows, for somebody who is here twice.
      const shown = own.find((row) => row.mentorUsername !== null) ?? own[0]!;
      const other = own.find(
        (row) =>
          row !== shown &&
          group.mentorUsername !== null &&
          row.mentorUsername === group.mentorUsername,
      );
      if (other) {
        throw new TRPCError({
          code: "CONFLICT",
          message: `${other.user.name} is in this course twice and has this mentor already.`,
        });
      }
      return shown.id;
    }),
  }));
  const mentorIds = mentorNames.map((name) => rowsOf.get(name)![0]!.user.id);
  await db.$transaction(async (tx) => {
    for (const { ids, mentorUsername } of changes) {
      await tx.enrolledUsers.updateMany({
        where: { id: { in: ids } },
        data: { mentorUsername },
      });
    }
    if (mentorIds.length > 0) await joinChat(tx, courseId, mentorIds);
  });
  return { changed: usernames.length };
}

/** Nobody goes who still has something here that would be lost. */
export async function removePerson(
  db: Db,
  { courseId, username }: { courseId: string; username: string },
) {
  const enrolments = await db.enrolledUsers.findMany({
    where: {
      courseId,
      username,
      user: { role: { in: ["STUDENT", "MENTOR"] } },
    },
    select: {
      id: true,
      user: { select: { id: true, name: true } },
      _count: { select: { submission: true } },
    },
  });
  const [first] = enrolments;
  if (!first) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Not in this course" });
  }
  const { id: userId, name } = first.user;
  if (enrolments.some(({ _count }) => _count.submission > 0)) {
    throw new TRPCError({
      code: "CONFLICT",
      message: `${name} has work in this course, which would be lost.`,
    });
  }
  const students = await db.enrolledUsers.count({
    where: { courseId, mentorUsername: username },
  });
  if (students > 0) {
    throw new TRPCError({
      code: "CONFLICT",
      message: `Give the students of ${name} another mentor first.`,
    });
  }
  await db.$transaction([
    db.enrolledUsers.deleteMany({
      where: { id: { in: enrolments.map(({ id }) => id) } },
    }),
    db.groupMember.deleteMany({
      where: { userId, group: { courseId, type: "COURSE" } },
    }),
  ]);
}
