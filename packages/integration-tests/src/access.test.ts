import { beforeAll, describe, expect, it } from "vitest";

import { db } from "@tutly/db";

import type { TestUser } from "./harness/factories";
import type { Api } from "./harness/session";
import { expectDenied } from "./harness/expect";
import {
  createAssignment,
  createClass,
  createClassroom,
  createOrganization,
  createSubmission,
  createUser,
  uid,
} from "./harness/factories";
import { anonymous, as } from "./harness/session";

async function createScene() {
  const room = await createClassroom();
  const [submission, idleMentor, elsewhere, draft, heldClass, file] =
    await Promise.all([
      createSubmission(room.enrollment, room.assignment),
      createUser(room.organization, { role: "MENTOR" }),
      createOrganization(),
      createAssignment(room.cls),
      createClass(room.course),
      db.file.create({
        data: {
          name: "notes.pdf",
          internalName: `${uid()}.pdf`,
          uploadedById: room.student.id,
        },
      }),
    ]);
  const [attendance, folder] = await Promise.all([
    db.attendance.create({
      data: {
        classId: heldClass.id,
        username: room.student.username,
        attended: true,
      },
    }),
    db.folder.create({
      data: { title: "Week 1", Class: { connect: { id: heldClass.id } } },
    }),
    db.notes.create({
      data: {
        userId: room.student.id,
        objectId: room.cls.id,
        category: "CLASS",
        description: "Private",
      },
    }),
    db.bookMarks.create({
      data: {
        userId: room.student.id,
        objectId: room.cls.id,
        category: "CLASS",
      },
    }),
  ]);
  const [otherOrgStudent, otherOrgMentor, otherOrgInstructor, otherOrgAdmin] =
    await Promise.all([
      createUser(elsewhere),
      createUser(elsewhere, { role: "MENTOR" }),
      createUser(elsewhere, { role: "INSTRUCTOR" }),
      createUser(elsewhere, { role: "ADMIN" }),
    ]);
  return {
    ...room,
    submission,
    idleMentor,
    otherOrgStudent,
    otherOrgMentor,
    otherOrgInstructor,
    otherOrgAdmin,
    /** An assignment nobody has submitted yet. */
    draft,
    /** A class in a folder, with the student's attendance. */
    heldClass,
    attendance,
    folder,
    /** A private file of the student. */
    file,
  };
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
  otherOrgInstructor: "an instructor of another organisation",
  otherOrgAdmin: "an admin of another organisation",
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
  {
    name: "statistics.studentHeatmapData",
    allowed: ["instructor", "mentor", "student"],
    call: (api, { course, student }) =>
      api.statistics.studentHeatmapData({
        courseId: course.id,
        studentUsername: student.username,
      }),
  },
  {
    name: "statistics.getPiechartData for a mentor",
    allowed: ["instructor", "mentor"],
    call: (api, { course, mentor }) =>
      api.statistics.getPiechartData({
        courseId: course.id,
        mentorUsername: mentor.username,
      }),
  },
  {
    name: "glimpse.getCohortReport",
    allowed: MENTORS,
    call: (api, { course }) =>
      api.glimpse.getCohortReport({ courseId: course.id }),
  },
  {
    name: "courses.foldersByCourseId",
    allowed: MEMBERS,
    call: (api, { course }) => api.courses.foldersByCourseId({ id: course.id }),
  },
  {
    name: "classes.getLatestForCourse",
    allowed: MEMBERS,
    call: (api, { course }) =>
      api.classes.getLatestForCourse({ courseId: course.id }),
  },
  {
    name: "classes.getClassDeletionInfo",
    allowed: STAFF,
    call: (api, { cls }) =>
      api.classes.getClassDeletionInfo({ classId: cls.id }),
  },
  {
    name: "attachments.getUnlinkedAssignments",
    allowed: STAFF,
    call: (api, { course }) =>
      api.attachments.getUnlinkedAssignments({ courseId: course.id }),
  },
  {
    name: "assignments.getAssignmentDetailsForSubmission",
    allowed: MEMBERS,
    call: (api, { assignment }) =>
      api.assignments.getAssignmentDetailsForSubmission({ id: assignment.id }),
  },
  {
    name: "testRuns.getForSubmission",
    allowed: ["instructor", "mentor", "student"],
    call: (api, { submission }) =>
      api.testRuns.getForSubmission({ submissionId: submission.id }),
  },
  {
    name: "vscode.resolveConfig",
    allowed: MEMBERS,
    call: (api, { assignment }) =>
      api.vscode.resolveConfig({ assignmentId: assignment.id, config: null }),
  },
  {
    name: "notes.getNote",
    allowed: ["instructor", "student"],
    call: (api, { student, cls }) =>
      api.notes.getNote({ userId: student.id, objectId: cls.id }),
  },
  {
    name: "bookmarks.getBookmark",
    allowed: ["instructor", "student"],
    call: (api, { student, cls }) =>
      api.bookmarks.getBookmark({ userId: student.id, objectId: cls.id }),
  },
  {
    name: "fileupload.getDownloadUrl",
    allowed: ["instructor", "student"],
    call: (api, { file }) => api.fileupload.getDownloadUrl({ fileId: file.id }),
  },
  {
    name: "agent.classes.list",
    allowed: MEMBERS,
    call: (api, { course }) => api.agent.classes.list({ courseId: course.id }),
  },
  {
    name: "agent.classes.get",
    allowed: MEMBERS,
    call: (api, { cls }) => api.agent.classes.get({ classId: cls.id }),
  },
  {
    name: "agent.assignments.list",
    allowed: MEMBERS,
    call: (api, { course }) =>
      api.agent.assignments.list({ courseId: course.id }),
  },
  {
    name: "agent.assignments.get",
    allowed: MEMBERS,
    call: (api, { assignment }) =>
      api.agent.assignments.get({ assignmentId: assignment.id }),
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
  {
    name: "attachments.deleteAttachment",
    allowed: STAFF,
    call: (api, { draft }) =>
      api.attachments.deleteAttachment({ id: draft.id }),
  },
  {
    name: "attachments.linkAssignmentToClass",
    allowed: STAFF,
    call: (api, { course, draft, heldClass }) =>
      api.attachments.linkAssignmentToClass({
        attachmentId: draft.id,
        classId: heldClass.id,
        courseId: course.id,
      }),
  },
  {
    name: "attachments.updateAttachmentSandboxTemplate",
    allowed: STAFF,
    call: (api, { draft }) =>
      api.attachments.updateAttachmentSandboxTemplate({
        id: draft.id,
        sandboxTemplate: { template: "react", files: { "/App.js": "run()" } },
      }),
  },
  {
    name: "assignments.updateWorkspaceConfig",
    allowed: STAFF,
    call: (api, { draft }) =>
      api.assignments.updateWorkspaceConfig({
        assignmentId: draft.id,
        testCommand: "npm test",
      }),
  },
  {
    name: "attendances.updateAttendanceRecord",
    allowed: STAFF,
    call: (api, { attendance, classmate }) =>
      api.attendances.updateAttendanceRecord({
        id: attendance.id,
        username: classmate.username,
      }),
  },
  {
    name: "attendances.deleteAttendanceRecord",
    allowed: STAFF,
    call: (api, { attendance }) =>
      api.attendances.deleteAttendanceRecord({ id: attendance.id }),
  },
  {
    name: "attendances.deleteClassAttendance",
    allowed: STAFF,
    call: (api, { heldClass }) =>
      api.attendances.deleteClassAttendance({ classId: heldClass.id }),
  },
  {
    name: "folders.updateFolder",
    allowed: STAFF,
    call: (api, { folder }) =>
      api.folders.updateFolder({ id: folder.id, title: "Changed" }),
  },
  {
    name: "reviews.updateReview",
    allowed: ["instructor", "mentor"],
    call: (api, { submission }) =>
      api.reviews.updateReview({
        submissionId: submission.id,
        status: "REVIEWED",
        manualScore: 7,
      }),
  },
  {
    name: "testRuns.enqueueOfficial",
    allowed: STAFF,
    call: (api, { submission }) =>
      api.testRuns.enqueueOfficial({ submissionId: submission.id }),
  },
  {
    name: "testRuns.rerunAllForAssignment",
    allowed: STAFF,
    call: (api, { assignment }) =>
      api.testRuns.rerunAllForAssignment({ assignmentId: assignment.id }),
  },
  {
    name: "submissions.saveSnapshot",
    allowed: ["student"],
    call: (api, { submission }) =>
      api.submissions.saveSnapshot({
        submissionId: submission.id,
        artifact: { fileName: "work.zip" },
      }),
  },
  {
    name: "submissions.submitWorkspace",
    allowed: ["student"],
    call: (api, { submission }) =>
      api.submissions.submitWorkspace({ submissionId: submission.id }),
  },
  {
    name: "fileupload.archiveFile",
    allowed: ["instructor", "student"],
    call: (api, { file }) =>
      api.fileupload.archiveFile({ fileId: file.id, reason: "Old" }),
  },
  {
    name: "fileupload.markFileUploaded",
    allowed: ["student"],
    call: (api, { file }) =>
      api.fileupload.markFileUploaded({ fileId: file.id }),
  },
  {
    name: "agent.courses.upsert",
    allowed: STAFF,
    call: (api, { course }) =>
      api.agent.courses.upsert({ courseId: course.id, title: "Changed" }),
  },
  {
    name: "agent.courses.delete",
    allowed: STAFF,
    call: (api, { course }) =>
      api.agent.courses.delete({ courseId: course.id }),
  },
  {
    name: "agent.classes.upsert",
    allowed: STAFF,
    call: (api, { course, cls }) =>
      api.agent.classes.upsert({
        courseId: course.id,
        classId: cls.id,
        title: "Changed",
      }),
  },
  {
    name: "agent.classes.delete",
    allowed: STAFF,
    call: (api, { cls }) => api.agent.classes.delete({ classId: cls.id }),
  },
  {
    name: "agent.assignments.upsert",
    allowed: STAFF,
    call: (api, { assignment }) =>
      api.agent.assignments.upsert({
        assignmentId: assignment.id,
        title: "Changed",
      }),
  },
  {
    name: "agent.assignments.delete",
    allowed: STAFF,
    call: (api, { draft }) =>
      api.agent.assignments.delete({ assignmentId: draft.id }),
  },
  {
    name: "agent.attendance.clear",
    allowed: STAFF,
    call: (api, { heldClass }) =>
      api.agent.attendance.clear({ classId: heldClass.id }),
  },
];

/** Everything a write above could change. */
const storedState = (scene: Scene) =>
  Promise.all([
    db.course.findUnique({
      where: { id: scene.course.id },
      include: {
        enrolledUsers: { orderBy: { id: "asc" } },
        classes: {
          orderBy: { id: "asc" },
          include: { Attendence: true, Folder: true },
        },
        attachments: {
          orderBy: { id: "asc" },
          include: { workspaceConfig: true },
        },
      },
    }),
    db.submission.findUnique({
      where: { id: scene.submission.id },
      include: { points: true, review: true, testRuns: true, artifacts: true },
    }),
    db.file.findUnique({ where: { id: scene.file.id } }),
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
  const OPERATIONS: Record<
    string,
    (api: Api, user: TestUser) => Promise<unknown>
  > = {
    "users.updateUser": (api, user) =>
      api.users.updateUser({
        id: user.id,
        name: "Changed",
        username: user.username,
        email: user.email!,
        role: "STUDENT",
      }),
    "users.disableUser": (api, user) => api.users.disableUser({ id: user.id }),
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

describe("actions that need a staff role", () => {
  const ACTIONS: Record<string, (api: Api) => Promise<unknown>> = {
    "courses.createCourse": (api) =>
      api.courses.createCourse({ title: "New", isPublished: false }),
    "users.createUser": (api) =>
      api.users.createUser({
        name: "New",
        username: `NEW_${uid()}`,
        email: `${uid()}@example.test`,
        password: "a-brand-new-password",
        role: "STUDENT",
      }),
    "users.bulkUpsert": (api) =>
      api.users.bulkUpsert([
        {
          name: "New",
          username: `NEW_${uid()}`,
          email: `${uid()}@example.test`,
          role: "STUDENT",
        },
      ]),
    "holidays.addHoliday": (api) =>
      api.holidays.addHoliday({
        reason: "Festival",
        startDate: "2030-01-01",
        endDate: "2030-01-02",
      }),
    "videos.requestUpload": (api) =>
      api.videos.requestUpload({
        fileName: "class.mp4",
        fileSize: 1024,
        mimeType: "video/mp4",
      }),
    "agent.courses.upsert": (api) => api.agent.courses.upsert({ title: "New" }),
  };

  it.each(Object.entries(ACTIONS))("%s", async (_name, call) => {
    const organization = await createOrganization();
    const api = async (role: "STUDENT" | "MENTOR" | "INSTRUCTOR") =>
      as(await createUser(organization, { role }));
    await expectDenied(call(await api("STUDENT")));
    await expectDenied(call(await api("MENTOR")));
    await expectDenied(call(await anonymous()));
    await expect(call(await api("INSTRUCTOR"))).resolves.toBeDefined();
  });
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
