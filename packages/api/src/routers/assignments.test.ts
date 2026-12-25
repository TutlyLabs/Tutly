import { describe, expect, it, vi } from "vitest";

import type { SessionUser } from "@tutly/auth/session";
import type { Role } from "@tutly/db/browser";

import type { SessionContext, TRPCContext } from "../trpc";
import { appRouter } from "../root";
import { createCallerFactory } from "../trpc";

vi.mock("@tutly/db", () => ({ db: {} }));
vi.mock("@tutly/storage", () => ({}));

interface SubmissionQuery {
  submissions: { select: Record<string, unknown> };
}

function callAs(role: Role, db: object) {
  const user = {
    id: role,
    username: role,
    role,
    organizationId: "org-1",
    organization: { id: "org-1" },
    adminForCourses: [],
  } as unknown as SessionUser;

  return createCallerFactory(appRouter)({
    db: db as unknown as TRPCContext["db"],
    session: { user, session: {} } as unknown as SessionContext,
    token: null,
    source: "test",
    headers: new Headers(),
    authMethod: "session",
  });
}

async function submissionSelects(role: Role) {
  const courses = vi
    .fn()
    .mockResolvedValue([{ id: "course-1", isPublished: true, classes: [] }]);
  const attachments = vi.fn().mockResolvedValue([]);
  await callAs(role, {
    course: { findMany: courses },
    attachment: { findMany: attachments },
  }).assignments.getAssignmentsPageData();

  const inClasses = courses.mock.lastCall?.[0] as {
    select: {
      classes: { select: { attachments: { include: SubmissionQuery } } };
    };
  };
  const withoutClass = attachments.mock.lastCall?.[0] as {
    include: SubmissionQuery;
  };
  return [
    inClasses.select.classes.select.attachments.include.submissions.select,
    withoutClass.include.submissions.select,
  ];
}

describe("assignments.getAssignmentsPageData", () => {
  it.each<Role>(["STUDENT", "MENTOR", "INSTRUCTOR"])(
    "tells %s whether each submission is reviewed",
    async (role) => {
      const selects = await submissionSelects(role);
      for (const select of selects) {
        expect(select).toMatchObject({
          points: { select: { id: true } },
          review: { select: { status: true } },
        });
      }
    },
  );
});

describe("the marks behind a student's result", () => {
  it("come with their maximum in the assignment list", async () => {
    for (const select of await submissionSelects("STUDENT")) {
      expect(select).toMatchObject({
        points: { select: { score: true, maxScore: true, category: true } },
      });
    }
  });

  it("are only the student's own on the course page", async () => {
    const attachments = vi.fn().mockResolvedValue([]);
    const enrolment = vi.fn().mockResolvedValue({ id: "enrolment-1" });
    await callAs("STUDENT", {
      enrolledUsers: { findFirst: enrolment },
      attachment: { findMany: attachments },
    }).attachments.getCourseAssignments({ courseId: "course-1" });

    expect(enrolment.mock.lastCall?.[0]).toMatchObject({
      where: { username: "STUDENT", courseId: "course-1" },
    });
    expect(attachments.mock.lastCall?.[0]).toMatchObject({
      include: {
        submissions: {
          where: { enrolledUserId: "enrolment-1", status: "SUBMITTED" },
          include: {
            points: { select: { category: true, score: true, maxScore: true } },
            review: { select: { status: true } },
          },
        },
      },
    });
  });
});
