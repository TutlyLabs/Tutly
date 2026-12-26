import { TRPCError } from "@trpc/server";

import type { Db } from "@tutly/db";
import { Prisma } from "@tutly/db/client";
import { copySandpackTemplates, hasTemplate } from "@tutly/storage";

import type {
  CopiedAssignment,
  CopyAssignments,
  CopyOptions,
  CopySources,
} from "../schemas/copy-assignments";
import type { TRPCContext } from "../trpc";
import {
  canManageCourse,
  requireCourseManageAccess,
  requireUser,
} from "./authorization";
import { ASSIGNMENT_DRAFT } from "./drafts";
import { idempotentId, withLock } from "./idempotency";
import { locatorFrom } from "./storage-locator";
import { readTestNames } from "./test-names";

type Course = Awaited<ReturnType<typeof requireCourseManageAccess>>;
/** The database, or a transaction on it. */
type Reader = Pick<Db, "attachment" | "$queryRaw">;

/** Without a college, only the courses of the same person belong together. */
const collegeOf = (course: Course) =>
  course.createdBy.organizationId ?? course.createdById;

/** The caller must run every one of these courses, all in one college. */
export async function requireCoursesOfOneCollege(
  ctx: TRPCContext,
  courseIds: readonly string[],
): Promise<Course[]> {
  const courses = await Promise.all(
    courseIds.map((id) => requireCourseManageAccess(ctx, id)),
  );
  if (new Set(courses.map(collegeOf)).size > 1) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Assignments can only be copied within one college",
    });
  }
  return courses;
}

/** Some assignments only have a class, so its course counts too. */
const assignmentsOf = (courseIds: string[]) => ({
  attachmentType: "ASSIGNMENT" as const,
  OR: [
    { courseId: { in: courseIds } },
    { courseId: null, class: { courseId: { in: courseIds } } },
  ],
});

/** Every course one could copy from, newest first, with what is in it. */
export async function copySources(
  ctx: TRPCContext,
  into: readonly Course[],
): Promise<CopySources> {
  const user = requireUser(ctx);
  const { createdBy, createdById } = into[0]!;
  const courses = await ctx.db.course.findMany({
    where: {
      id: { notIn: into.map(({ id }) => id) },
      createdBy: createdBy.organizationId
        ? { organizationId: createdBy.organizationId }
        : { id: createdById, organizationId: null },
    },
    select: {
      id: true,
      title: true,
      createdById: true,
      createdBy: { select: { organizationId: true } },
      courseAdmins: { select: { id: true } },
    },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
  });
  const mine = courses.filter((course) => canManageCourse(user, course));
  const counts = await ctx.db.$queryRaw<{ id: string; count: number }[]>`
    select coalesce(a."courseId", k."courseId") as id, count(*)::int as count
    from "Attachment" a left join "Class" k on k.id = a."classId"
    where a."attachmentType" = 'ASSIGNMENT'
      and coalesce(a."courseId", k."courseId")
        = any(${mine.map(({ id }) => id)}::text[])
    group by 1`;
  const countOf = new Map(counts.map(({ id, count }) => [id, count]));
  return mine.flatMap(({ id, title }) => {
    const assignments = countOf.get(id);
    return assignments ? [{ id, title, assignments }] : [];
  });
}

interface NumberedClass {
  id: string;
  title: string;
  courseId: string;
  number: number;
}

const numberedClasses = (db: Reader, courseIds: string[]) =>
  db.$queryRaw<NumberedClass[]>`
    select id, title, "courseId", (row_number() over (
      partition by "courseId" order by coalesce("startTime", "createdAt"), id
    ))::int as number
    from "Class" where "courseId" = any(${courseIds}::text[])
    order by "courseId", number`;

export interface PlacedAssignment {
  id: string;
  title: string;
  /** The number of its class. */
  number: number | null;
}

const plain = (title: string) =>
  title.trim().replace(/\s+/g, " ").toLowerCase();

/**
 * Which assignment of the other course is the same one: the same title in the
 * class with the same number, or else a title that is there only once. Each one
 * counts for a single source, so two with the same title stay two.
 */
export function findSameAssignments(
  sources: readonly PlacedAssignment[],
  existing: readonly PlacedAssignment[],
): Map<string, PlacedAssignment> {
  const same = new Map<string, PlacedAssignment>();
  const left = new Set(existing);
  const match = (
    source: PlacedAssignment,
    isThere: (other: PlacedAssignment) => boolean,
  ) => {
    const found = [...left].find(
      (other) => plain(other.title) === plain(source.title) && isThere(other),
    );
    if (!found) return;
    same.set(source.id, found);
    left.delete(found);
  };

  for (const source of sources) {
    match(source, ({ number }) => number === source.number);
  }
  for (const source of sources) {
    const namesakes = sources.filter(
      ({ title }) => plain(title) === plain(source.title),
    );
    if (!same.has(source.id) && namesakes.length === 1) {
      match(source, () => true);
    }
  }
  return same;
}

const STARTER = {
  submissionId: null,
  isLatest: true,
  kind: { in: ["STARTER" as const, "MIGRATION" as const] },
};

/** What the page needs to choose assignments and their classes. */
export async function copyOptions(
  db: Db,
  from: Course,
  into: readonly Course[],
): Promise<CopyOptions> {
  const intoIds = into.map(({ id }) => id);
  const courseIds = [from.id, ...intoIds];
  const [courses, classes, sources, existing] = await Promise.all([
    db.course.findMany({
      where: { id: { in: courseIds } },
      select: { id: true, title: true },
    }),
    numberedClasses(db, courseIds),
    db.attachment.findMany({
      where: assignmentsOf([from.id]),
      select: {
        id: true,
        title: true,
        submissionMode: true,
        dueDate: true,
        courseId: true,
        classId: true,
        testNames: true,
        gitTemplateRepo: true,
        _count: {
          select: {
            testCases: { where: { visibility: "VISIBLE" } },
            artifacts: { where: STARTER },
          },
        },
      },
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    }),
    db.attachment.findMany({
      where: assignmentsOf(intoIds),
      select: {
        id: true,
        title: true,
        courseId: true,
        classId: true,
        class: { select: { courseId: true } },
      },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    }),
  ]);

  const refOf = ({ id }: Course) => courses.find((course) => course.id === id)!;
  const classOf = new Map(
    classes.map(({ id, title, number }) => [id, { id, title, number }]),
  );
  const placeOf = (classId: string | null) =>
    (classId && classOf.get(classId)) || null;
  const placed = <T extends { classId: string | null }>(assignment: T) => ({
    ...assignment,
    number: placeOf(assignment.classId)?.number ?? null,
  });
  const targets = intoIds.map((courseId) => {
    const there = existing.filter(
      (other) => (other.courseId ?? other.class?.courseId) === courseId,
    );
    return {
      courseId,
      classes: classes.filter((cls) => cls.courseId === courseId),
      same: findSameAssignments(sources.map(placed), there.map(placed)),
    };
  });
  const classIdOf = new Map(existing.map(({ id, classId }) => [id, classId]));

  const assignments = await Promise.all(
    sources.map(async (source) => {
      const cls = placeOf(source.classId);
      return {
        id: source.id,
        title: source.title,
        submissionMode: source.submissionMode,
        dueDate: source.dueDate,
        class: cls,
        tests:
          source._count.testCases +
          (readTestNames(source.testNames)?.tests.length ?? 0),
        hasStarterCode:
          source.gitTemplateRepo !== null ||
          source._count.artifacts > 0 ||
          (source.submissionMode === "SANDBOX" &&
            (await hasTemplate(locatorIn(from, source)))),
        into: targets.map(({ courseId, classes: choices, same }) => {
          const there = same.get(source.id);
          return {
            courseId,
            suggestedClassId:
              choices.find(({ number }) => number === cls?.number)?.id ?? null,
            alreadyThere: there
              ? {
                  id: there.id,
                  class: placeOf(classIdOf.get(there.id) ?? null),
                }
              : null,
          };
        }),
      };
    }),
  );
  return {
    from: refOf(from),
    into: into.map((course, position) => ({
      ...refOf(course),
      classes: targets[position]!.classes.map(({ id }) => classOf.get(id)!),
    })),
    assignments: assignments.sort(
      (a, b) => (b.class?.number ?? 0) - (a.class?.number ?? 0),
    ),
  };
}

const locatorIn = (
  course: Course,
  { id, courseId }: { id: string; courseId: string | null },
) => locatorFrom({ id, courseId, course: courseId ? course : null });

interface PlannedCopy {
  id: string;
  sourceId: string;
  courseId: string;
  classId: string | null;
}

/** The same request always means the same rows, so it can be repeated. */
const planOf = (userId: string, input: CopyAssignments): PlannedCopy[] =>
  input.into.flatMap(({ courseId, assignments }) =>
    assignments.map(({ id, classId }) => ({
      id: idempotentId(
        userId,
        `copy-assignment:${courseId}:${id}`,
        input.idempotencyKey,
      ),
      sourceId: id,
      courseId,
      classId,
    })),
  );

const lockOf = (course: Course) => ["copy-assignments", collegeOf(course)];

async function findCopies(
  db: Reader,
  plan: readonly PlannedCopy[],
): Promise<CopiedAssignment[]> {
  const rows = await db.attachment.findMany({
    where: { id: { in: plan.map(({ id }) => id) } },
    select: { id: true, title: true, classId: true, dueDate: true },
  });
  return plan.flatMap(({ id, sourceId, courseId }) => {
    const row = rows.find((copy) => copy.id === id);
    return row ? [{ ...row, sourceId, courseId }] : [];
  });
}

async function requireFreePlaces(
  db: Reader,
  plan: readonly (PlannedCopy & { title: string })[],
) {
  const courseIds = [...new Set(plan.map(({ courseId }) => courseId))];
  const [classes, existing] = await Promise.all([
    numberedClasses(db, courseIds),
    db.attachment.findMany({
      where: assignmentsOf(courseIds),
      select: { title: true, courseId: true, classId: true },
    }),
  ]);
  for (const { classId, courseId, title } of plan) {
    if (
      classId &&
      !classes.some((cls) => cls.id === classId && cls.courseId === courseId)
    ) {
      throw new TRPCError({ code: "NOT_FOUND", message: "Class not found" });
    }
    const isTaken = existing.some(
      (other) =>
        plain(other.title) === plain(title) &&
        other.classId === classId &&
        (classId !== null || other.courseId === courseId),
    );
    if (isTaken) {
      throw new TRPCError({
        code: "CONFLICT",
        message: `"${title}" is already there. Nothing was copied.`,
      });
    }
  }
}

/** The originals in the order they were made, once everything about them fits. */
async function findSources(
  db: Reader,
  from: Course,
  plan: readonly PlannedCopy[],
) {
  const ids = [...new Set(plan.map(({ sourceId }) => sourceId))];
  const sources = await db.attachment.findMany({
    where: { id: { in: ids }, ...assignmentsOf([from.id]) },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  if (sources.length !== ids.length) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Assignment not found" });
  }
  const copies = sources.flatMap((source) =>
    plan
      .filter(({ sourceId }) => sourceId === source.id)
      .map((planned) => ({ source, title: source.title, ...planned })),
  );
  await requireFreePlaces(db, copies);
  return copies;
}

const json = (value: Prisma.JsonValue) =>
  value === null ? Prisma.DbNull : (value as Prisma.InputJsonValue);

/**
 * Copies assignments with everything that makes them up, and nothing that
 * students or reviewers added. All of them or none.
 */
export async function copyAssignments(
  db: Db,
  userId: string,
  from: Course,
  into: readonly Course[],
  input: CopyAssignments,
): Promise<{ copies: CopiedAssignment[]; isNew: boolean }> {
  const plan = planOf(userId, input);
  const earlier = await findCopies(db, plan);
  if (earlier.length > 0) return { copies: earlier, isNew: false };

  // Files first: nobody sees them before the rows, and they take the longest.
  const planned = await findSources(db, from, plan);
  await copySandpackTemplates(
    planned.map((copy) => ({
      from: locatorIn(from, copy.source),
      to: locatorIn(into.find(({ id }) => id === copy.courseId)!, copy),
    })),
  );

  return withLock(db, lockOf(from), async (tx) => {
    const done = await findCopies(tx, plan);
    if (done.length > 0) return { copies: done, isNew: false };

    const copies = await findSources(tx, from, plan);
    const ofSources = {
      assignmentId: { in: copies.map(({ sourceId }) => sourceId) },
    };
    const [configs, testCases, artifacts] = await Promise.all([
      // With the exercise, which holds the solution and is left out elsewhere.
      tx.assignmentConfig.findMany({
        where: ofSources,
        omit: { exercise: false },
      }),
      tx.assignmentTestCase.findMany({ where: ofSources }),
      tx.assignmentArtifact.findMany({
        where: {
          ...ofSources,
          submissionId: null,
          OR: [{ isLatest: true }, { testCases: { some: {} } }],
        },
      }),
    ]);

    const now = Date.now();
    await tx.attachment.createMany({
      data: copies.map(({ source, id, courseId, classId }, position) => ({
        ...source,
        id,
        courseId,
        classId,
        detailsJson: json(source.detailsJson),
        hiddenTestFiles: json(source.hiddenTestFiles),
        testNames: json(source.testNames),
        // A date that has passed would make the work late from the start.
        dueDate:
          source.dueDate && source.dueDate.getTime() > now
            ? source.dueDate
            : null,
        // Lists sort by this, so the copies keep the order of the originals.
        createdAt: new Date(now - copies.length + position),
        updatedAt: new Date(now),
      })),
    });
    await tx.assignmentConfig.createMany({
      data: copies.flatMap(({ id, sourceId }) =>
        configs
          .filter(({ assignmentId }) => assignmentId === sourceId)
          .map((config) => ({
            ...config,
            id: undefined,
            assignmentId: id,
            grading: json(config.grading),
            publicTestMetadata: json(config.publicTestMetadata),
            exercise: json(config.exercise),
          })),
      ),
    });
    // Uploaded archives never change, so the copy can use the same object.
    const archiveId = (copyId: string, artifactId: string) =>
      idempotentId(copyId, "archive", artifactId);
    await tx.assignmentArtifact.createMany({
      data: copies.flatMap(({ id, sourceId }) =>
        artifacts
          .filter(({ assignmentId }) => assignmentId === sourceId)
          .map((artifact) => ({
            ...artifact,
            id: archiveId(id, artifact.id),
            assignmentId: id,
            manifest: json(artifact.manifest),
          })),
      ),
    });
    await tx.assignmentTestCase.createMany({
      data: copies.flatMap(({ id, sourceId }) =>
        testCases
          .filter(({ assignmentId }) => assignmentId === sourceId)
          .map((testCase) => ({
            ...testCase,
            id: undefined,
            assignmentId: id,
            artifactId:
              testCase.artifactId && archiveId(id, testCase.artifactId),
            metadata: json(testCase.metadata),
          })),
      ),
    });
    return { copies: await findCopies(tx, plan), isNew: true };
  });
}

/**
 * Takes back what the same input has copied, as long as no student has started:
 * a draft or a run counts as well. A second call finds nothing and is harmless.
 */
export async function undoCopyAssignments(
  db: Db,
  userId: string,
  into: readonly Course[],
  input: CopyAssignments,
): Promise<{ deleted: number }> {
  const ids = planOf(userId, input).map(({ id }) => id);
  const { deleted, started } = await withLock(
    db,
    lockOf(into[0]!),
    async (tx) => {
      // Holds off hand-ins until this is done.
      await tx.$executeRaw`
        select 1 from "Attachment" where id = any(${ids}::text[]) for update`;
      const [submissions, drafts] = await Promise.all([
        tx.submission.count({ where: { attachmentId: { in: ids } } }),
        tx.playgroundDraft.count({
          where: { key: { in: ids.map((id) => `${ASSIGNMENT_DRAFT}${id}`) } },
        }),
      ]);
      if (submissions + drafts > 0) return { deleted: 0, started: true };
      const { count } = await tx.attachment.deleteMany({
        where: { id: { in: ids } },
      });
      return { deleted: count, started: false };
    },
  );
  if (started) {
    throw new TRPCError({
      code: "CONFLICT",
      message: "A student has already started, so the copy stays.",
    });
  }
  return { deleted };
}
