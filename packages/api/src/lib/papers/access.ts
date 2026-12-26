import { TRPCError } from "@trpc/server";

import type { Db } from "@tutly/db";
import type { Prisma } from "@tutly/db/browser";
import type { Times } from "@tutly/utils/papers";

import type { StoredPaper } from "../../schemas/papers";
import type { TRPCContext } from "../../trpc";
import type { Transaction } from "../idempotency";
import { readPaper } from "../../schemas/papers";
import { canManageCourse, requireUser } from "../authorization";

const TEST_FIELDS = {
  id: true,
  title: true,
  details: true,
  courseId: true,
  opensAt: true,
  dueDate: true,
  minutes: true,
  paper: true,
  course: {
    select: {
      id: true,
      title: true,
      isPublished: true,
      createdById: true,
      createdBy: {
        select: {
          name: true,
          image: true,
          organizationId: true,
          organization: { select: { testLogDays: true } },
        },
      },
      courseAdmins: { select: { id: true } },
    },
  },
} satisfies Prisma.AttachmentSelect;

export type Test = Omit<
  NonNullable<Awaited<ReturnType<typeof findTest>>>,
  "paper" | "dueDate" | "course" | "courseId"
> & {
  courseId: string;
  course: NonNullable<
    NonNullable<Awaited<ReturnType<typeof findTest>>>["course"]
  >;
  closesAt: Date | null;
  paper: StoredPaper;
};

const findTest = (db: Db | Transaction, id: string) =>
  db.attachment.findUnique({
    where: { id, attachmentType: "TEST" },
    select: TEST_FIELDS,
  });

const notFound = () =>
  new TRPCError({ code: "NOT_FOUND", message: "Test not found" });

export async function loadTest(
  db: Db | Transaction,
  id: string,
): Promise<Test> {
  const row = await findTest(db, id);
  if (!row?.course) throw notFound();
  const { dueDate, paper, course, ...rest } = row;
  return {
    ...rest,
    course,
    courseId: course.id,
    closesAt: dueDate,
    paper: readPaper(paper),
  };
}

/** `null` while the test is a draft. */
export function timesOf(
  test: Pick<Test, "opensAt" | "closesAt" | "minutes">,
): Times | null {
  const { opensAt, closesAt, minutes } = test;
  return opensAt && closesAt ? { opensAt, closesAt, minutes } : null;
}

export async function requireTestToManage(ctx: TRPCContext, id: string) {
  const user = requireUser(ctx);
  const test = await loadTest(ctx.db, id);
  if (!canManageCourse(user, test.course)) throw notFound();
  return test;
}

/**
 * Whoever may be in the room: those who manage the course for everybody, and a
 * mentor for the own students.
 */
export async function requireTestToWatch(ctx: TRPCContext, id: string) {
  const user = requireUser(ctx);
  const test = await loadTest(ctx.db, id);
  if (canManageCourse(user, test.course)) return { user, test, mentor: null };
  const own =
    user.role === "MENTOR"
      ? await ctx.db.enrolledUsers.count({
          where: { courseId: test.courseId, mentorUsername: user.username },
        })
      : 0;
  if (own === 0 || !timesOf(test)) throw notFound();
  return { user, test, mentor: user.username };
}

/** A student of the course, once the test is planned and meant for them. */
export async function requireTestToWrite(ctx: TRPCContext, id: string) {
  const user = requireUser(ctx);
  const test = await loadTest(ctx.db, id);
  const times = timesOf(test);
  const isMeant = !test.paper.only || test.paper.only.includes(user.username);
  if (user.role !== "STUDENT" || !times || !isMeant || !test.course.isPublished)
    throw notFound();

  const enrolment = await ctx.db.enrolledUsers.findFirst({
    where: { username: user.username, courseId: test.courseId },
    select: { id: true },
    orderBy: { createdAt: "asc" },
  });
  if (!enrolment) throw notFound();
  return { user, test, times, enrolment };
}
