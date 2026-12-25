import { beforeAll, describe, expect, it } from "vitest";

import type { User } from "@tutly/db";
import { db } from "@tutly/db";

import type { Classroom } from "./harness/factories";
import type { Api } from "./harness/session";
import { expectDenied } from "./harness/expect";
import {
  createClassroom,
  createOrganization,
  createSubmission,
  createUser,
  uid,
} from "./harness/factories";
import { anonymous, as } from "./harness/session";

async function createScene() {
  const room = await createClassroom();
  const [submission, idleMentor, elsewhere] = await Promise.all([
    createSubmission(room.enrollment, room.assignment),
    createUser(room.organization, { role: "MENTOR" }),
    createOrganization(),
  ]);
  const [otherOrgStudent, otherOrgMentor] = await Promise.all([
    createUser(elsewhere),
    createUser(elsewhere, { role: "MENTOR" }),
  ]);
  return { ...room, submission, idleMentor, otherOrgStudent, otherOrgMentor };
}

type Scene = Awaited<ReturnType<typeof createScene>>;

const ACTORS = {
  instructor: "the course instructor",
  mentor: "the student's mentor",
  otherMentor: "another mentor of the course",
  student: "the student",
  classmate: "a classmate",
  idleMentor: "a mentor without the course",
  outsider: "a student who is not enrolled",
  otherOrgStudent: "a student of another organisation",
  otherOrgMentor: "a mentor of another organisation",
  visitor: "a visitor who is not signed in",
} as const;

type Actor = keyof typeof ACTORS;

const actors = Object.keys(ACTORS) as Actor[];
const STAFF: Actor[] = ["instructor"];
const MENTORS: Actor[] = ["instructor", "mentor", "otherMentor"];
const MEMBERS: Actor[] = [...MENTORS, "student", "classmate"];

const apiFor = (scene: Scene, actor: Actor) =>
  actor === "visitor" ? anonymous() : as(scene[actor]);

interface Rule {
  name: string;
  allowed: Actor[];
  call: (api: Api, scene: Scene) => Promise<unknown>;
}

const READS: Rule[] = [
  {
    name: "courses.getCourseByCourseId",
    allowed: MEMBERS,
    call: (api, { course }) =>
      api.courses.getCourseByCourseId({ id: course.id }),
  },
  {
    name: "classes.getClassesByCourseId",
    allowed: MEMBERS,
    call: (api, { course }) =>
      api.classes.getClassesByCourseId({ courseId: course.id }),
  },
  {
    name: "classes.getClassDetails",
    allowed: MEMBERS,
    call: (api, { cls }) => api.classes.getClassDetails({ id: cls.id }),
  },
  {
    name: "assignments.getAssignmentDetailData",
    allowed: MEMBERS,
    call: (api, { assignment }) =>
      api.assignments.getAssignmentDetailData({ assignmentId: assignment.id }),
  },
  {
    name: "assignments.getAssignmentEvaluateData",
    allowed: MENTORS,
    call: (api, { assignment }) =>
      api.assignments.getAssignmentEvaluateData({
        assignmentId: assignment.id,
      }),
  },
  {
    name: "assignments.getCourseStudentStats",
    allowed: MENTORS,
    call: (api, { course }) =>
      api.assignments.getCourseStudentStats({ courseId: course.id }),
  },
  {
    name: "users.getAllEnrolledUsers",
    allowed: MENTORS,
    call: (api, { course }) =>
      api.users.getAllEnrolledUsers({ courseId: course.id }),
  },
  {
    name: "attendances.viewAttendanceByClassId",
    allowed: MENTORS,
    call: (api, { cls }) =>
      api.attendances.viewAttendanceByClassId({ classId: cls.id }),
  },
  {
    name: "assignments.getTutorStudentAssignmentsData",
    allowed: ["instructor", "mentor"],
    call: (api, { student }) =>
      api.assignments.getTutorStudentAssignmentsData({
        userId: student.username,
      }),
  },
  {
    name: "submissions.getSubmissionForPlayground",
    allowed: ["instructor", "mentor", "student"],
    call: (api, { submission }) =>
      api.submissions.getSubmissionForPlayground({
        submissionId: submission.id,
      }),
  },
  {
    name: "statistics.studentBarchartData",
    allowed: ["instructor", "mentor", "student"],
    call: (api, { course, student }) =>
      api.statistics.studentBarchartData({
        courseId: course.id,
        studentUsername: student.username,
      }),
  },
];

const newAssignment = {
  title: "Changed",
  attachmentType: "ASSIGNMENT",
  submissionMode: "EXTERNAL_LINK",
} as const;

const newClass = {
  classTitle: "Changed",
  videoLink: null,
  videoType: "YOUTUBE",
} as const;

const WRITES: Rule[] = [
  {
    name: "courses.updateCourse",
    allowed: STAFF,
    call: (api, { course }) =>
      api.courses.updateCourse({
        id: course.id,
        title: "Changed",
        isPublished: false,
      }),
  },
  {
    name: "courses.deleteCourse",
    allowed: STAFF,
    call: (api, { course }) => api.courses.deleteCourse({ id: course.id }),
  },
  {
    name: "courses.enrollStudentToCourse",
    allowed: STAFF,
    call: (api, { course, outsider }) =>
      api.courses.enrollStudentToCourse({
        courseId: course.id,
        username: outsider.username,
      }),
  },
  {
    name: "courses.unenrollStudentFromCourse",
    allowed: STAFF,
    call: (api, { course, classmate }) =>
      api.courses.unenrollStudentFromCourse({
        courseId: course.id,
        username: classmate.username,
      }),
  },
  {
    name: "courses.updateMentor",
    allowed: STAFF,
    call: (api, { course, student, otherMentor }) =>
      api.courses.updateMentor({
        courseId: course.id,
        username: student.username,
        mentorUsername: otherMentor.username,
      }),
  },
  {
    name: "classes.createClass",
    allowed: STAFF,
    call: (api, { course }) =>
      api.classes.createClass({ ...newClass, courseId: course.id }),
  },
  {
    name: "classes.updateClass",
    allowed: STAFF,
    call: (api, { course, cls }) =>
      api.classes.updateClass({
        ...newClass,
        courseId: course.id,
        classId: cls.id,
      }),
  },
  {
    name: "classes.deleteClass",
    allowed: STAFF,
    call: (api, { cls }) => api.classes.deleteClass({ classId: cls.id }),
  },
  {
    name: "attachments.createAttachment",
    allowed: STAFF,
    call: (api, { course, cls }) =>
      api.attachments.createAttachment({
        ...newAssignment,
        courseId: course.id,
        classId: cls.id,
      }),
  },
  {
    name: "attachments.updateAttachment",
    allowed: STAFF,
    call: (api, { assignment }) =>
      api.attachments.updateAttachment({ ...newAssignment, id: assignment.id }),
  },
  {
    name: "attendances.postAttendance",
    allowed: STAFF,
    call: (api, { cls, student }) =>
      api.attendances.postAttendance({
        classId: cls.id,
        maxInstructionDuration: 45,
        data: [{ username: student.username, Duration: 60 }],
      }),
  },
  {
    name: "points.addPoints",
    allowed: ["instructor", "mentor"],
    call: (api, { submission }) =>
      api.points.addPoints({
        submissionId: submission.id,
        marks: [{ category: "STYLING", score: 10 }],
      }),
  },
  {
    name: "submissions.addOverallFeedback",
    allowed: ["instructor", "mentor"],
    call: (api, { submission }) =>
      api.submissions.addOverallFeedback({
        submissionId: submission.id,
        feedback: "Changed",
      }),
  },
  {
    name: "submissions.deleteSubmission",
    allowed: ["instructor", "mentor"],
    call: (api, { submission }) =>
      api.submissions.deleteSubmission({ submissionId: submission.id }),
  },
];

/** Everything a write above could change. */
const storedState = ({ course, assignment, submission, cls }: Scene) =>
  Promise.all([
    db.course.findUnique({
      where: { id: course.id },
      include: {
        enrolledUsers: { orderBy: { id: "asc" } },
        classes: { orderBy: { id: "asc" } },
        attachments: { orderBy: { id: "asc" } },
      },
    }),
    db.attachment.findUnique({ where: { id: assignment.id } }),
    db.submission.findUnique({
      where: { id: submission.id },
      include: { points: true },
    }),
    db.attendance.findMany({ where: { classId: cls.id } }),
  ]);

describe.each(READS)("reading with $name", ({ allowed, call }) => {
  let scene: Scene;

  beforeAll(async () => {
    scene = await createScene();
  });

  it.each(actors)("%s", async (actor) => {
    const request = call(await apiFor(scene, actor), scene);
    if (allowed.includes(actor)) await expect(request).resolves.toBeDefined();
    else await expectDenied(request);
  });
});

describe.each(WRITES)("writing with $name", ({ allowed, call }) => {
  it.each(allowed)("%s is allowed", async (actor) => {
    const scene = await createScene();
    const before = await storedState(scene);
    await call(await apiFor(scene, actor), scene);
    expect(await storedState(scene)).not.toEqual(before);
  });

  it("is refused for everyone else and changes nothing", async () => {
    const scene = await createScene();
    const before = await storedState(scene);
    for (const actor of actors.filter((name) => !allowed.includes(name))) {
      await expectDenied(call(await apiFor(scene, actor), scene));
      expect(await storedState(scene), ACTORS[actor]).toEqual(before);
    }
  });
});

describe("managing people", () => {
  const OPERATIONS: Record<string, (api: Api, user: User) => Promise<unknown>> =
    {
      "users.updateUser": (api, user) =>
        api.users.updateUser({
          id: user.id,
          name: "Changed",
          username: user.username,
          email: user.email!,
          role: "STUDENT",
        }),
      "users.disableUser": (api, user) =>
        api.users.disableUser({ id: user.id }),
      "users.deleteUser": (api, user) => api.users.deleteUser({ id: user.id }),
      "users.instructor_resetPassword": (api, user) =>
        api.users.instructor_resetPassword({
          email: user.email!,
          newPassword: "a-brand-new-password",
        }),
    };

  const storedUser = (id: string) =>
    db.user.findUnique({ where: { id }, include: { accounts: true } });

  describe.each(Object.entries(OPERATIONS))("%s", (_name, call) => {
    it("is allowed for an instructor of the organisation", async () => {
      const organization = await createOrganization();
      const target = await createUser(organization, { password: uid() });
      const before = await storedUser(target.id);
      const instructor = await createUser(organization, { role: "INSTRUCTOR" });

      await call(await as(instructor), target);
      expect(await storedUser(target.id)).not.toEqual(before);
    });

    it("is refused for everyone else and changes nothing", async () => {
      const [organization, elsewhere] = await Promise.all([
        createOrganization(),
        createOrganization(),
      ]);
      const target = await createUser(organization, { password: uid() });
      const before = await storedUser(target.id);
      const refused = await Promise.all([
        createUser(organization, { role: "MENTOR" }),
        createUser(organization),
        createUser(elsewhere, { role: "INSTRUCTOR" }),
        createUser(elsewhere, { role: "ADMIN" }),
      ]);

      for (const user of refused) {
        await expectDenied(call(await as(user), target));
      }
      await expectDenied(call(await anonymous(), target));
      expect(await storedUser(target.id)).toEqual(before);
    });
  });

  it.each(["ADMIN", "SUPER_ADMIN"] as const)(
    "only a super admin can create an account with the %s role",
    async (role) => {
      const organization = await createOrganization();
      const create = async (
        creator: "INSTRUCTOR" | "ADMIN" | "SUPER_ADMIN",
      ) => {
        const id = uid();
        const api = await as(await createUser(organization, { role: creator }));
        return api.users.createUser({
          name: id,
          username: id,
          email: `${id}@example.test`,
          password: "a-brand-new-password",
          role,
        });
      };
      await expectDenied(create("INSTRUCTOR"));
      await expectDenied(create("ADMIN"));
      expect(await create("SUPER_ADMIN")).toMatchObject({ role });
    },
  );
});

describe("platform administration", () => {
  it.each(["STUDENT", "MENTOR", "INSTRUCTOR", "ADMIN"] as const)(
    "is refused for %s",
    async (role) => {
      const api = await as(
        await createUser(await createOrganization(), { role }),
      );
      await expectDenied(api.superAdmin.dashboardStats());
      await expectDenied(api.superAdmin.listOrganizations({}));
    },
  );

  it("is allowed for SUPER_ADMIN", async () => {
    const api = await as(await createUser(null, { role: "SUPER_ADMIN" }));
    await expect(api.superAdmin.dashboardStats()).resolves.toBeDefined();
  });
});

describe("personal data", () => {
  it("is refused without a session", async () => {
    const api = await anonymous();
    await expectDenied(api.users.getUserProfile());
    await expectDenied(api.notifications.getNotifications());
    await expectDenied(api.chat.getMyGroups());
    await expectDenied(api.dashboard.getStudentDashboardData());
  });

  it("does not list courses or assignments of a course to an outsider", async () => {
    const scene = await createScene();
    for (const actor of ["outsider", "otherOrgStudent"] as const) {
      const api = await apiFor(scene, actor);
      const { course } = scene;
      expect(await api.courses.getEnrolledCourses()).toEqual([]);
      expect(
        await api.attachments.getCourseAssignments({ courseId: course.id }),
      ).toEqual([]);
    }
  });
});
