import { TRPCError } from "@trpc/server";

import type { Prisma } from "@tutly/db/client";
import { runsCourses } from "@tutly/auth/roles";

import type { TRPCContext } from "../trpc";
import { courseAccessSelect } from "./workspace-access";

/**
 * Resource-scoped authorization.
 *
 * Static role grants (`@tutly/auth`) answer "may this role ever do X". They
 * cannot answer "may this user do X *to this record*", which is the majority of
 * real checks here. Everything in this module is that second question, plus the
 * organization tenancy filter — which is a universal filter, not a permission:
 * holding `user:read` never means reading another tenant's users.
 *
 * `./workspace-access` holds the assignment/submission-scoped variants and is
 * re-exported below so callers have one import site.
 */

export {
  courseAccessSelect,
  canManageAssignment,
  requireAssignmentReadAccess,
  requireAssignmentManageAccess,
  getStudentEnrollmentForAssignment,
  requireSubmissionReadAccess,
  requireSubmissionReviewAccess,
} from "./workspace-access";

export type AuthedUser = NonNullable<
  NonNullable<TRPCContext["session"]>["user"]
>;

const STAFF_ROLES = new Set(["INSTRUCTOR", "ADMIN", "SUPER_ADMIN"]);

export function isStaff(user: AuthedUser) {
  return STAFF_ROLES.has(user.role);
}

/** Staff powers stop at the organisation boundary; only SUPER_ADMIN crosses it. */
export function isStaffOfOrganization(
  user: AuthedUser,
  organizationId: string | null | undefined,
) {
  if (user.role === "SUPER_ADMIN") return true;
  return (
    isStaff(user) &&
    Boolean(user.organizationId) &&
    user.organizationId === organizationId
  );
}

/** `where` fragment for users the caller shares an organisation with. */
export function organizationUserFilter(user: AuthedUser) {
  return user.organizationId
    ? { organizationId: user.organizationId }
    : { id: user.id };
}

/** Anyone above STUDENT. */
export function isMentorOrAbove(user: AuthedUser) {
  return user.role !== "STUDENT";
}

export function requireUser(ctx: TRPCContext): AuthedUser {
  const user = ctx.session?.user;
  if (!user) throw new TRPCError({ code: "UNAUTHORIZED" });
  return user;
}

/** For what only the person themselves decides, not staff viewing as them. */
export function requireOwnSession(ctx: TRPCContext): AuthedUser {
  const user = requireUser(ctx);
  const session: object = ctx.session?.session ?? {};
  if ("impersonatedBy" in session && session.impersonatedBy) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Only the person themselves can change this",
    });
  }
  return user;
}

export function requireStaff(ctx: TRPCContext): AuthedUser {
  const user = requireUser(ctx);
  if (!isStaff(user)) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Staff access required",
    });
  }
  return user;
}

/* -------------------------------------------------------------------------- */
/* Organization tenancy                                                       */
/* -------------------------------------------------------------------------- */

/**
 * Universal tenancy filter. Users without an organization are only ever visible
 * to themselves, so a null organizationId can never match another null one.
 */
export function isSameOrganization(
  user: AuthedUser,
  other: { organizationId: string | null },
) {
  return (
    user.organizationId !== null && user.organizationId === other.organizationId
  );
}

export function requireSameOrganization(
  user: AuthedUser,
  other: { id?: string; organizationId: string | null },
) {
  if (other.id && other.id === user.id) return;
  if (!isSameOrganization(user, other)) {
    // NOT_FOUND, not FORBIDDEN: a cross-tenant record must not be confirmed to exist.
    throw new TRPCError({ code: "NOT_FOUND", message: "User not found" });
  }
}

/** Loads a user by id and asserts it is in the caller's organization. */
export async function requireUserInOrganization(
  ctx: TRPCContext,
  userId: string,
) {
  const actor = requireUser(ctx);
  const target = await ctx.db.user.findUnique({
    where: { id: userId },
    select: { id: true, username: true, role: true, organizationId: true },
  });
  if (!target) {
    throw new TRPCError({ code: "NOT_FOUND", message: "User not found" });
  }
  requireSameOrganization(actor, target);
  return target;
}

/** Loads a user by username and asserts it is in the caller's organization. */
export async function requireUsernameInOrganization(
  ctx: TRPCContext,
  username: string,
) {
  const actor = requireUser(ctx);
  const target = await ctx.db.user.findUnique({
    where: { username },
    select: { id: true, username: true, role: true, organizationId: true },
  });
  if (!target) {
    throw new TRPCError({ code: "NOT_FOUND", message: "User not found" });
  }
  requireSameOrganization(actor, target);
  return target;
}

/* -------------------------------------------------------------------------- */
/* Course scope                                                               */
/* -------------------------------------------------------------------------- */

type CourseForAccess = {
  id: string;
  isPersonal: boolean;
  createdById: string;
  createdBy?: { organizationId: string | null } | null;
  courseAdmins: { id: string }[];
};

export function isCourseOwner(
  user: AuthedUser,
  course: { createdById: string },
) {
  return course.createdById === user.id;
}

export function isCourseAdmin(user: AuthedUser, course: CourseForAccess) {
  if (course.courseAdmins.some((admin) => admin.id === user.id)) return true;
  return user.adminForCourses.some((c) => c.id === course.id);
}

/**
 * Owner, explicit course admin, or staff of the course's organisation. Nobody
 * is staff of a personal course; its owner has `ownCourses`.
 */
export function canManageCourse(user: AuthedUser, course: CourseForAccess) {
  return (
    !course.isPersonal &&
    (isCourseOwner(user, course) ||
      isCourseAdmin(user, course) ||
      isStaffOfOrganization(user, course.createdBy?.organizationId))
  );
}

/** What the caller has asked for by its id. */
type Asked = "Course" | "Class";

// The same words for what does not exist and for what is not theirs, so that
// nobody can probe which ids exist.
const notFound = (asked: Asked) =>
  new TRPCError({ code: "NOT_FOUND", message: `${asked} not found` });

/** A personal course does not exist for anybody but its owner. */
async function loadCourse(ctx: TRPCContext, courseId: string, asked: Asked) {
  const user = requireUser(ctx);
  const course = await ctx.db.course.findUnique({
    where: { id: courseId },
    select: courseAccessSelect,
  });
  if (!course || (course.isPersonal && !isCourseOwner(user, course)))
    throw notFound(asked);
  return course;
}

export async function requireCourseManageAccess(
  ctx: TRPCContext,
  courseId: string,
  asked: Asked = "Course",
) {
  const user = requireUser(ctx);
  const course = await loadCourse(ctx, courseId, asked);
  if (!canManageCourse(user, course)) throw notFound(asked);
  return course;
}

export function requireCourseCreateAccess(ctx: TRPCContext): AuthedUser {
  const user = requireUser(ctx);
  if (!runsCourses(user.role)) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Only instructors can create courses",
    });
  }
  return user;
}

/** Stricter than manage: only whoever created the course. */
export async function requireCourseDeleteAccess(
  ctx: TRPCContext,
  courseId: string,
) {
  const user = requireUser(ctx);
  if (!runsCourses(user.role)) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Only instructors can delete courses",
    });
  }
  const course = await loadCourse(ctx, courseId, "Course");
  if (!isCourseOwner(user, course)) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Course not found" });
  }
  return { user, course };
}

/** Managers, mentors with a mentee in the course, and enrolled students. */
export async function requireCourseReadAccess(
  ctx: TRPCContext,
  courseId: string,
  asked: Asked = "Course",
) {
  const user = requireUser(ctx);
  const course = await loadCourse(ctx, courseId, asked);
  // Nobody but the owner comes this far.
  if (course.isPersonal || canManageCourse(user, course)) return course;

  const membership = await ctx.db.enrolledUsers.count({
    where: {
      courseId,
      OR: [{ username: user.username }, { mentorUsername: user.username }],
    },
  });
  if (membership === 0) throw notFound(asked);
  return course;
}

async function loadClass(ctx: TRPCContext, classId: string) {
  const cls = await ctx.db.class.findUnique({
    where: { id: classId },
    select: { id: true, courseId: true, videoId: true },
  });
  if (!cls?.courseId) throw notFound("Class");
  return { ...cls, courseId: cls.courseId };
}

/** Same as above but keyed off a class, which is the id most routers hold. */
export async function requireClassReadAccess(
  ctx: TRPCContext,
  classId: string,
) {
  const cls = await loadClass(ctx, classId);
  await requireCourseReadAccess(ctx, cls.courseId, "Class");
  return cls;
}

/** For what needs somebody else, because an owner is alone in a personal course. */
export async function requireSharedClassAccess(
  ctx: TRPCContext,
  classId: string,
) {
  const cls = await loadClass(ctx, classId);
  const course = await requireCourseReadAccess(ctx, cls.courseId, "Class");
  if (course.isPersonal) throw notFound("Class");
  return cls;
}

export async function requireClassManageAccess(
  ctx: TRPCContext,
  classId: string,
) {
  const cls = await loadClass(ctx, classId);
  await requireCourseManageAccess(ctx, cls.courseId, "Class");
  return cls;
}

/** A class may reuse a folder of its own course, or one nothing uses yet. */
export async function requireFolderForCourse(
  ctx: TRPCContext,
  folderId: string,
  courseId: string,
) {
  const folder = await ctx.db.folder.findUnique({
    where: { id: folderId },
    select: { Class: { select: { courseId: true } } },
  });
  if (
    !folder ||
    (folder.Class.length > 0 &&
      !folder.Class.some((cls) => cls.courseId === courseId))
  ) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Folder not found" });
  }
}

/** The uploader, or anyone who manages a course the video is already used in. */
export async function requireVideoLinkAccess(
  ctx: TRPCContext,
  videoId: string,
) {
  const user = requireUser(ctx);
  const video = await ctx.db.video.findUnique({
    where: { id: videoId },
    select: {
      uploadedById: true,
      class: {
        select: {
          course: { select: courseAccessSelect },
        },
      },
    },
  });
  if (
    !video ||
    (video.uploadedById !== user.id &&
      !video.class.some(
        ({ course }) => course && canManageCourse(user, course),
      ))
  ) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Video not found" });
  }
}

/** Every course that `requireCourseReadAccess` lets the user read. */
export function readableCourses(user: AuthedUser): Prisma.CourseWhereInput {
  const { id, username, organizationId } = user;
  const made = { createdById: id };
  if (user.role === "SUPER_ADMIN") return { OR: [made, { isPersonal: false }] };
  return {
    OR: [
      made,
      {
        isPersonal: false,
        OR: [
          { courseAdmins: { some: { id } } },
          {
            enrolledUsers: {
              some: { OR: [{ username }, { mentorUsername: username }] },
            },
          },
          ...(isStaff(user) && organizationId
            ? [{ createdBy: { organizationId } }]
            : []),
        ],
      },
    ],
  };
}

/** Anyone who can read a course that the video is used in. */
export async function requireVideoViewAccess(
  ctx: TRPCContext,
  videoId: string,
) {
  const user = requireUser(ctx);
  const course = readableCourses(user);
  const personal = { isPersonal: true, createdById: user.id };
  const found = await ctx.db.video.findFirst({
    where: {
      id: videoId,
      class: {
        some:
          user.role === "SUPER_ADMIN"
            ? { OR: [{ courseId: null }, { course }] }
            : { course },
      },
    },
    select: {
      id: true,
      videoType: true,
      videoLink: true,
      status: true,
      hlsPlaylistUrl: true,
      duration: true,
      class: { where: { course: personal }, select: { id: true }, take: 1 },
    },
  });
  if (!found) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Video not found" });
  }
  const { class: own, ...video } = found;
  return { ...video, isPersonal: own.length > 0 };
}

/* -------------------------------------------------------------------------- */
/* Mentor / student scope                                                     */
/* -------------------------------------------------------------------------- */

/** True when `studentUsername` is enrolled under this mentor anywhere. */
export async function isMentorOfStudent(
  ctx: TRPCContext,
  mentorUsername: string,
  studentUsername: string,
  courseId?: string,
) {
  const count = await ctx.db.enrolledUsers.count({
    where: {
      username: studentUsername,
      mentorUsername,
      ...(courseId ? { courseId } : {}),
    },
  });
  return count > 0;
}

/**
 * The canonical fix for the "arbitrary username override" family: a procedure
 * takes an optional username and used to trust it outright. Staff may target
 * anyone in their organization, a mentor only their own mentees, and everyone
 * else only themselves.
 */
export async function resolveTargetUsername(
  ctx: TRPCContext,
  requested: string | null | undefined,
  courseId?: string,
): Promise<string> {
  const user = requireUser(ctx);
  if (!requested || requested === user.username) return user.username;

  const target = await requireUsernameInOrganization(ctx, requested);

  if (isStaff(user)) return target.username;
  if (
    user.role === "MENTOR" &&
    (await isMentorOfStudent(ctx, user.username, target.username, courseId))
  ) {
    return target.username;
  }

  throw new TRPCError({
    code: "FORBIDDEN",
    message: "You cannot access this user's data",
  });
}

/** As above, but for procedures keyed on a mentor username rather than a student. */
export async function resolveTargetMentorUsername(
  ctx: TRPCContext,
  requested: string | null | undefined,
): Promise<string> {
  const user = requireUser(ctx);
  if (!requested || requested === user.username) return user.username;
  if (!isStaff(user)) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "You cannot access this mentor's data",
    });
  }
  const target = await requireUsernameInOrganization(ctx, requested);
  return target.username;
}

/** Self, the student's mentor, or staff. */
export async function requireStudentDataAccess(
  ctx: TRPCContext,
  studentUsername: string,
  courseId?: string,
) {
  const user = requireUser(ctx);
  if (studentUsername === user.username) return;
  if (isStaff(user)) {
    await requireUsernameInOrganization(ctx, studentUsername);
    return;
  }
  if (
    user.role === "MENTOR" &&
    (await isMentorOfStudent(ctx, user.username, studentUsername, courseId))
  ) {
    return;
  }
  throw new TRPCError({
    code: "FORBIDDEN",
    message: "You cannot access this user's data",
  });
}

/* -------------------------------------------------------------------------- */
/* Record ownership                                                           */
/* -------------------------------------------------------------------------- */

/** Owner of the record, or staff. Used for notes, bookmarks, doubt responses. */
export function requireRecordOwner(
  ctx: TRPCContext,
  record: { userId?: string | null; username?: string | null },
  { allowStaff = false }: { allowStaff?: boolean } = {},
) {
  const user = requireUser(ctx);
  if (record.userId && record.userId === user.id) return;
  if (record.username && record.username === user.username) return;
  if (allowStaff && isStaff(user)) return;
  throw new TRPCError({ code: "NOT_FOUND", message: "Record not found" });
}

/* -------------------------------------------------------------------------- */
/* Files                                                                      */
/* -------------------------------------------------------------------------- */

const fileInclude = {
  uploadedBy: { select: { organizationId: true } },
} as const;

/**
 * Files carry no course link, only an uploader and a public flag, so scoping
 * stops at uploader / public / staff. Anything finer needs a schema change.
 */
export async function requireFileReadAccess(ctx: TRPCContext, fileId: string) {
  const user = requireUser(ctx);
  const file = await ctx.db.file.findUnique({
    where: { id: fileId },
    include: fileInclude,
  });
  if (!file) {
    throw new TRPCError({ code: "NOT_FOUND", message: "File not found" });
  }
  if (file.isPublic) return file;
  if (file.uploadedById === user.id) return file;
  if (isStaffOfOrganization(user, file.uploadedBy?.organizationId)) return file;
  throw new TRPCError({ code: "NOT_FOUND", message: "File not found" });
}

export async function requireFileManageAccess(
  ctx: TRPCContext,
  fileId: string,
) {
  const user = requireUser(ctx);
  const file = await ctx.db.file.findUnique({
    where: { id: fileId },
    include: fileInclude,
  });
  if (!file) {
    throw new TRPCError({ code: "NOT_FOUND", message: "File not found" });
  }
  if (
    file.uploadedById === user.id ||
    isStaffOfOrganization(user, file.uploadedBy?.organizationId)
  ) {
    return file;
  }
  throw new TRPCError({ code: "NOT_FOUND", message: "File not found" });
}
