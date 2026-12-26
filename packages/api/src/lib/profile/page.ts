import { Prisma } from "@tutly/db/client";

import type { TRPCContext } from "../../trpc";
import type { ProfileSection, Viewer } from "./audience";
import { enqueueAndForget } from "../../jobs/enqueue";
import { readSkills } from "../../jobs/read-skills";
import {
  isMentorOfStudent,
  isSameOrganization,
  isStaffOfOrganization,
  organizationUserFilter,
  requireUser,
} from "../authorization";
import { getCertificates } from "../certificates";
import { getWorkTotals } from "../points";
import { audienceOf, shownSections, visibleSections } from "./audience";
import { getBadges } from "./badges";
import { normalizeHandle } from "./handle";
import { getProof } from "./proof";
import { getWork } from "./work";

const UNAVAILABLE = { isPrivate: true } as const;

const PERSON = {
  id: true,
  name: true,
  username: true,
  email: true,
  image: true,
  role: true,
  organizationId: true,
  organization: { select: { name: true } },
  isProfilePublic: true,
  createdAt: true,
  profile: true,
  enrolledUsers: {
    select: {
      course: { select: { id: true, title: true, image: true } },
      startDate: true,
    },
    take: 10,
  },
} satisfies Prisma.UserSelect;

type Person = Prisma.UserGetPayload<{ select: typeof PERSON }>;

/**
 * A handle, an earlier handle, or inside the college a username. For everyone
 * else a username is never looked up, so it cannot be told apart from an
 * address that does not exist.
 */
async function findPerson(ctx: TRPCContext, address: string) {
  const handle = normalizeHandle(address);
  const viewer = ctx.session?.user;
  const find = (where: Prisma.UserWhereInput) =>
    ctx.db.user.findFirst({
      where: { ...where, disabledAt: null },
      select: PERSON,
    });

  const byHandle =
    (await find({ profile: { handle } })) ??
    (await find({ profile: { previousHandles: { has: handle } } }));
  if (byHandle || !viewer) return byHandle;
  return find({
    username: address,
    ...(viewer.role === "SUPER_ADMIN" ? {} : organizationUserFilter(viewer)),
  });
}

/** Instructors and admins of the person's own college, not the mentor. */
export const canTakeDown = (
  { session }: TRPCContext,
  viewer: Viewer,
  { organizationId }: Pick<Person, "organizationId">,
) =>
  viewer === "STAFF" &&
  Boolean(session?.user && isStaffOfOrganization(session.user, organizationId));

async function viewerOf(ctx: TRPCContext, person: Person): Promise<Viewer> {
  const viewer = ctx.session?.user;
  if (!viewer) return "ANYONE";
  if (viewer.id === person.id) return "SELF";
  if (isStaffOfOrganization(viewer, person.organizationId)) return "STAFF";
  if (!isSameOrganization(viewer, person)) return "ANYONE";
  return viewer.role === "MENTOR" &&
    (await isMentorOfStudent(ctx, viewer.username, person.username))
    ? "STAFF"
    : "COLLEGE";
}

type Row = Record<string, unknown>;

function pick(value: unknown, keys: readonly string[]): Row {
  const source = (value ?? {}) as Row;
  return Object.fromEntries(
    keys.filter((key) => source[key] != null).map((key) => [key, source[key]]),
  );
}

const pickEach = (value: unknown, keys: readonly string[]) =>
  Array.isArray(value) ? value.map((row) => pick(row, keys)) : [];

/** `null` for anything but a text with something in it. */
export const textOrNull = (value: unknown) =>
  (typeof value === "string" && value.trim()) || null;

/** Short lines of the owner's own for the top of the page. */
function introOf(profile: Person["profile"]) {
  const { openTo, place } = (profile?.metadata ?? {}) as Row;
  return { openTo: textOrNull(openTo), place: textOrNull(place) };
}

/** Only for a page that is open to anyone, so never for people under 18. */
export const takesMessages = (person: Person) =>
  person.email !== null &&
  ((person.profile?.metadata ?? {}) as Row).takesMessages === true &&
  audienceOf(person, new Date()) === "ANYONE";

/** Only what is named here leaves the server; a new column stays hidden. */
function profileDetails(
  profile: NonNullable<Person["profile"]>,
  shows: ReadonlySet<ProfileSection>,
  viewer: Viewer,
) {
  const about = shows.has("about");
  const links = shows.has("links");
  return {
    headline: profile.headline,
    skills: shows.has("skills") ? profile.skills : [],
    aboutMe: about ? profile.aboutMe : null,
    hobbies: about ? profile.hobbies : [],
    experiences: about
      ? pickEach(profile.experiences, [
          "company",
          "role",
          "workLocation",
          "workCity",
          "startDate",
          "endDate",
          "description",
        ])
      : [],
    socialLinks: links
      ? pick(profile.socialLinks, [
          "facebook",
          "linkedin",
          "twitter",
          "quora",
          "website",
        ])
      : {},
    professionalProfiles: links
      ? pick(profile.professionalProfiles, [
          "github",
          "leetcode",
          "codechef",
          "codeforces",
          "hackerrank",
        ])
      : {},
    academicDetails:
      viewer === "STAFF"
        ? profile.academicDetails
        : shows.has("college")
          ? pick(profile.academicDetails, ["college", "branch", "academicYear"])
          : {},
    metadata: {
      projects: shows.has("projects")
        ? pickEach(pick(profile.metadata, ["projects"]).projects, [
            "title",
            "description",
            "url",
            "techStack",
          ])
        : [],
    },
    address: {},
    dateOfBirth: null,
    gender: null,
  };
}

type Activity = { date: string; count: number }[];

async function getActivity(
  ctx: TRPCContext,
  person: Person,
  viewer: Viewer,
  shows: ReadonlySet<ProfileSection>,
): Promise<Activity> {
  const since = new Date();
  since.setDate(since.getDate() - 364);
  since.setHours(0, 0, 0, 0);

  if (person.role === "STUDENT") {
    if (!shows.has("activity")) return [];
    return ctx.db.$queryRaw<Activity>`
      select to_char(s."submissionDate", 'YYYY-MM-DD') as date,
        count(*)::int as count
      from submission s
      join "EnrolledUsers" e on e.id = s."enrolledUserId"
      where e.username = ${person.username} and s."submissionDate" >= ${since}
      group by 1`;
  }
  // The working days of a mentor or instructor are nobody else's business.
  if (viewer !== "SELF") return [];
  return ctx.db.$queryRaw<Activity>`
    select to_char(p."createdAt", 'YYYY-MM-DD') as date,
      count(*)::int as count
    from "Course" c
    join "EnrolledUsers" e on e."courseId" = c.id
    join submission s on s."enrolledUserId" = e.id
    join "Point" p on p."submissionId" = s.id
    where c."createdById" = ${person.id} and p."createdAt" >= ${since}
    group by 1`;
}

async function getStudentStats(ctx: TRPCContext, person: Person) {
  const [work, attendance] = await Promise.all([
    getWorkTotals(ctx.db, Prisma.sql`e.username = ${person.username}`),
    ctx.db.attendance.groupBy({
      by: ["attended"],
      where: { username: person.username },
      _count: true,
    }),
  ]);
  const attended = attendance.find((row) => row.attended)?._count ?? 0;
  const recorded = attendance.reduce((sum, row) => sum + row._count, 0);
  return {
    totalPoints: work.points,
    totalSubmissions: work.submissions,
    assignmentsEvaluated: work.evaluatedAssignments,
    attendancePercentage:
      recorded > 0 ? Math.round((attended / recorded) * 100) : null,
  };
}

async function getTeaching(ctx: TRPCContext, person: Person, stats: boolean) {
  const courses = await ctx.db.course.findMany({
    where: { createdById: person.id },
    select: { id: true, title: true, image: true },
  });
  if (!stats) return { courses, stats: null };
  const inCourses = { courseId: { in: courses.map((course) => course.id) } };
  const [totalStudents, totalAssignments] = await Promise.all([
    ctx.db.enrolledUsers.count({ where: inCourses }),
    ctx.db.attachment.count({
      where: { ...inCourses, attachmentType: { notIn: ["TEST", "PRACTICE"] } },
    }),
  ]);
  return {
    courses,
    stats: { totalStudents, totalCourses: courses.length, totalAssignments },
  };
}

async function buildPage(
  ctx: TRPCContext,
  person: Person,
  viewer: Viewer,
  shows: ReadonlySet<ProfileSection>,
) {
  const isClose = viewer === "SELF" || viewer === "STAFF";
  const teaches = person.role === "INSTRUCTOR" || person.role === "MENTOR";
  const showsCollege = shows.has("college");

  const [certificates, badges, work, proof, activityHeatmap, stats, teaching] =
    await Promise.all([
      shows.has("certificates") ? getCertificates(ctx.db, person.id) : [],
      shows.has("activity") ? getBadges(ctx.db, person) : [],
      shows.has("projects")
        ? getWork(ctx.db, person, { viewer, showsCollege })
        : [],
      person.role === "STUDENT"
        ? getProof(ctx.db, person, { isSelf: viewer === "SELF", shows })
        : null,
      getActivity(ctx, person, viewer, shows),
      isClose && person.role === "STUDENT"
        ? getStudentStats(ctx, person)
        : null,
      teaches && showsCollege ? getTeaching(ctx, person, isClose) : null,
    ]);

  if (proof?.unread)
    void enqueueAndForget(
      readSkills,
      { username: person.username },
      { key: `${person.id}:${proof.unread}` },
    );

  return {
    id: viewer === "ANYONE" ? null : person.id,
    handle: person.profile?.handle ?? null,
    username: isClose ? person.username : null,
    isSelf: viewer === "SELF",
    canTakeDown: canTakeDown(ctx, viewer, person),
    /** A visitor without an account can open it. */
    isOpen: audienceOf(person, new Date()) === "ANYONE",
    name: person.name,
    image: person.image,
    role: person.role,
    ...introOf(person.profile),
    takesMessages: takesMessages(person),
    college: showsCollege ? (person.organization?.name ?? null) : null,
    createdAt: person.createdAt,
    enrolledUsers: showsCollege ? person.enrolledUsers : [],
    profile:
      person.profile &&
      (viewer === "SELF"
        ? person.profile
        : profileDetails(person.profile, shows, viewer)),
    work,
    certificates,
    badges,
    proof,
    taughtCourses: teaching?.courses.slice(0, 10) ?? [],
    stats,
    instructorStats: teaching?.stats ?? null,
    activityHeatmap,
  };
}

/** `null` when the caller may not see the page or it does not exist. */
export async function openProfile(ctx: TRPCContext, address: string) {
  const person = await findPerson(ctx, address);
  if (!person) return null;
  const viewer = await viewerOf(ctx, person);
  const shows = visibleSections(viewer, person, new Date());
  return shows && { person, viewer, shows };
}

/**
 * One answer for unknown, disabled and not allowed, so that trying addresses
 * tells nothing.
 */
export async function getProfilePage(ctx: TRPCContext, address: string) {
  const open = await openProfile(ctx, address);
  return open
    ? buildPage(ctx, open.person, open.viewer, open.shows)
    : UNAVAILABLE;
}

/**
 * For pictures and files, which are passed on: whoever makes them, they hold
 * what visitors get. The owner's own view would put hidden parts in them.
 */
export async function getPageToPassOn(ctx: TRPCContext, address: string) {
  const person = (await openProfile(ctx, address))?.person;
  return person
    ? buildPage(ctx, person, "ANYONE", shownSections(person, new Date()))
    : null;
}

/** The caller's own page as a visitor gets it once it is open to anyone. */
export async function getProfilePreview(ctx: TRPCContext) {
  const person = await ctx.db.user.findUniqueOrThrow({
    where: { id: requireUser(ctx).id },
    select: PERSON,
  });
  return buildPage(ctx, person, "ANYONE", shownSections(person, new Date()));
}
