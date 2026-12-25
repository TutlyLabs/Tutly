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

async function submissionSelects(role: Role) {
  const courses = vi
    .fn()
    .mockResolvedValue([{ id: "course-1", isPublished: true, classes: [] }]);
  const attachments = vi.fn().mockResolvedValue([]);
  const user = {
    id: role,
    username: role,
    role,
    organizationId: "org-1",
    organization: { id: "org-1" },
    adminForCourses: [],
  } as unknown as SessionUser;

  await createCallerFactory(appRouter)({
    db: {
      course: { findMany: courses },
      attachment: { findMany: attachments },
    } as unknown as TRPCContext["db"],
    session: { user, session: {} } as unknown as SessionContext,
    token: null,
    source: "test",
    headers: new Headers(),
    authMethod: "session",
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
