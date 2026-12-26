import { TRPCError } from "@trpc/server";
import { describe, expect, it, vi } from "vitest";

import type { SessionUser } from "@tutly/auth/session";
import type { Role } from "@tutly/db/browser";

import type { SessionContext, TRPCContext } from "../trpc";
import { chatRouter } from "../routers/chat";
import { classesRouter } from "../routers/classes";
import { codingPlatformsRouter } from "../routers/codingPlatforms";
import { sandboxRouter } from "../routers/sandbox";
import { videosRouter } from "../routers/videos";
import { createCallerFactory } from "../trpc";
import {
  canManageAssignment,
  requireAssignmentManageAccess,
  requireAssignmentReadAccess,
  requireCourseManageAccess,
  requireCourseReadAccess,
  requireFileManageAccess,
  requireFileReadAccess,
  requireSubmissionReviewAccess,
} from "./authorization";

const storage = vi.hoisted(() => ({
  readSandpackTemplate: vi.fn(),
  readSubmission: vi.fn(),
}));
vi.mock("@tutly/db", () => ({ db: {} }));
vi.mock("@tutly/storage", () => storage);

function user(role: Role, organizationId: string | null, id = "caller") {
  return {
    id,
    username: id.toUpperCase(),
    role,
    organizationId,
    organization: organizationId ? { id: organizationId } : null,
    adminForCourses: [],
  } as unknown as SessionUser;
}

function makeCtx(sessionUser: SessionUser, db: unknown): TRPCContext {
  return {
    db: db as TRPCContext["db"],
    session: { user: sessionUser, session: {} } as unknown as SessionContext,
    token: null,
    source: "test",
    headers: new Headers(),
    authMethod: "session",
  };
}

async function codeOf(run: () => Promise<unknown>) {
  try {
    await run();
  } catch (error) {
    return error instanceof TRPCError ? error.code : String(error);
  }
  return "OK";
}

const course = {
  id: "course-a",
  createdById: "owner-a",
  createdBy: { organizationId: "org-a" },
  courseAdmins: [],
};

const one = (row: unknown) => ({ findUnique: vi.fn().mockResolvedValue(row) });
const nobodyEnrolled = {
  count: vi.fn().mockResolvedValue(0),
  findFirst: vi.fn().mockResolvedValue(null),
};

const STAFF: [Role, string | null, boolean][] = [
  ["INSTRUCTOR", "org-a", true],
  ["ADMIN", "org-a", true],
  ["SUPER_ADMIN", null, true],
  ["INSTRUCTOR", "org-b", false],
  ["ADMIN", "org-b", false],
  ["INSTRUCTOR", null, false],
  ["MENTOR", "org-a", false],
  ["STUDENT", "org-a", false],
];

describe("course access", () => {
  const db = { course: one(course), enrolledUsers: nobodyEnrolled };

  it.each(STAFF)("%s of %s: %s", async (role, org, allowed) => {
    const ctx = makeCtx(user(role, org), db);
    const expected = allowed ? "OK" : "NOT_FOUND";
    expect(await codeOf(() => requireCourseManageAccess(ctx, "course-a"))).toBe(
      expected,
    );
    expect(await codeOf(() => requireCourseReadAccess(ctx, "course-a"))).toBe(
      expected,
    );
  });

  it("does not treat two missing organisations as the same one", async () => {
    const ctx = makeCtx(user("INSTRUCTOR", null), {
      ...db,
      course: one({ ...course, createdBy: { organizationId: null } }),
    });
    expect(await codeOf(() => requireCourseManageAccess(ctx, "course-a"))).toBe(
      "NOT_FOUND",
    );
  });
});

describe("assignment and submission access", () => {
  const linked = { id: "a1", course, class: null };
  const viaClass = { id: "a1", course: null, class: { course } };
  const unlinked = { id: "a1", course: null, class: null };

  it.each(STAFF)("%s of %s: %s", async (role, org, allowed) => {
    for (const attachment of [linked, viaClass]) {
      const ctx = makeCtx(user(role, org), {
        attachment: one(attachment),
        submission: one({
          id: "s1",
          assignment: attachment,
          enrolledUser: { username: "STU", mentorUsername: "MEN" },
        }),
        enrolledUsers: nobodyEnrolled,
      });
      const expected = allowed ? "OK" : "FORBIDDEN";
      expect(await codeOf(() => requireAssignmentReadAccess(ctx, "a1"))).toBe(
        expected,
      );
      expect(await codeOf(() => requireAssignmentManageAccess(ctx, "a1"))).toBe(
        expected,
      );
      expect(await codeOf(() => requireSubmissionReviewAccess(ctx, "s1"))).toBe(
        expected,
      );
    }
  });

  it("keeps assignments without a course to super admins", () => {
    expect(canManageAssignment(user("INSTRUCTOR", "org-a"), unlinked)).toBe(
      false,
    );
    expect(canManageAssignment(user("SUPER_ADMIN", null), unlinked)).toBe(true);
  });

  it("does not match enrolments that have no course", async () => {
    const enrolledUsers = {
      count: vi.fn().mockResolvedValue(1),
      findFirst: vi.fn().mockResolvedValue({ id: "e1" }),
    };
    const ctx = makeCtx(user("STUDENT", "org-a"), {
      attachment: one(unlinked),
      enrolledUsers,
    });
    expect(await codeOf(() => requireAssignmentReadAccess(ctx, "a1"))).toBe(
      "FORBIDDEN",
    );
    expect(enrolledUsers.findFirst).not.toHaveBeenCalled();
  });

  it("lets an enrolled student read an assignment linked through a class", async () => {
    const enrolledUsers = {
      findFirst: vi.fn().mockResolvedValue({ id: "e1" }),
    };
    const ctx = makeCtx(user("STUDENT", "org-a"), {
      attachment: one(viaClass),
      enrolledUsers,
    });
    expect(await codeOf(() => requireAssignmentReadAccess(ctx, "a1"))).toBe(
      "OK",
    );
    expect(enrolledUsers.findFirst).toHaveBeenCalledWith({
      where: { courseId: "course-a", username: "CALLER" },
    });
  });
});

describe("file access", () => {
  const file = (over: object = {}) => ({
    id: "f1",
    isPublic: false,
    uploadedById: "uploader",
    uploadedBy: { organizationId: "org-a" },
    ...over,
  });

  it.each(STAFF)("%s of %s: %s", async (role, org, allowed) => {
    const ctx = makeCtx(user(role, org), { file: one(file()) });
    const expected = allowed ? "OK" : "NOT_FOUND";
    expect(await codeOf(() => requireFileReadAccess(ctx, "f1"))).toBe(expected);
    expect(await codeOf(() => requireFileManageAccess(ctx, "f1"))).toBe(
      expected,
    );
  });

  it("keeps uploader and public access", async () => {
    const uploader = makeCtx(user("STUDENT", "org-b", "uploader"), {
      file: one(file()),
    });
    expect(await codeOf(() => requireFileManageAccess(uploader, "f1"))).toBe(
      "OK",
    );
    const reader = makeCtx(user("STUDENT", "org-b"), {
      file: one(file({ isPublic: true })),
    });
    expect(await codeOf(() => requireFileReadAccess(reader, "f1"))).toBe("OK");
    expect(await codeOf(() => requireFileManageAccess(reader, "f1"))).toBe(
      "NOT_FOUND",
    );
  });
});

describe("videos", () => {
  const video = (over: object = {}) => ({
    id: "v1",
    uploadedById: "uploader",
    status: "READY",
    class: [{ courseId: "course-a", course }],
    ...over,
  });

  it("scopes status to people who can see the course", async () => {
    const read = (u: SessionUser) =>
      codeOf(() =>
        createCallerFactory(videosRouter)(
          makeCtx(u, { video: one(video()), enrolledUsers: nobodyEnrolled }),
        ).getStatus({ videoId: "v1" }),
      );
    expect(await read(user("INSTRUCTOR", "org-a"))).toBe("OK");
    expect(await read(user("INSTRUCTOR", "org-b"))).toBe("NOT_FOUND");
    expect(await read(user("STUDENT", "org-a", "uploader"))).toBe("OK");
  });

  it("lists runs for the caller's organisation", async () => {
    const db = {
      video: {
        findMany: vi.fn().mockResolvedValue([]),
        groupBy: vi.fn().mockResolvedValue([]),
      },
    };
    await createCallerFactory(videosRouter)(
      makeCtx(user("INSTRUCTOR", "org-a"), db),
    ).listRuns({ status: "all", limit: 50 });

    const scope = {
      OR: [
        { uploadedById: "caller" },
        {
          class: {
            some: { course: { createdBy: { organizationId: "org-a" } } },
          },
        },
      ],
    };
    for (const call of [db.video.findMany, db.video.groupBy]) {
      expect(call.mock.calls[0]?.[0]).toMatchObject({ where: scope });
    }
  });

  it("only the uploader can abandon an upload", async () => {
    const abandon = async (uploadedById: string | null) => {
      const db = {
        video: {
          ...one(video({ uploadedById, class: [] })),
          delete: vi.fn(),
        },
      };
      const code = await codeOf(() =>
        createCallerFactory(videosRouter)(
          makeCtx(user("STUDENT", "org-a"), db),
        ).abandon({ videoId: "v1" }),
      );
      expect(db.video.delete).not.toHaveBeenCalled();
      return code;
    };
    expect(await abandon("somebody")).toBe("FORBIDDEN");
    // Never uploaded, so there is nothing to abandon.
    expect(await abandon(null)).toBe("OK");
  });
});

describe("classes.createClass", () => {
  const create = (
    over: { video?: unknown; folder?: unknown },
    input: object,
  ) => {
    const db = {
      course: one(course),
      video: one(over.video ?? null),
      folder: one(over.folder ?? null),
      class: { create: vi.fn().mockResolvedValue({ id: "c1" }) },
      chatGroup: { findFirst: vi.fn().mockResolvedValue(null) },
    };
    return codeOf(() =>
      createCallerFactory(classesRouter)(
        makeCtx(user("INSTRUCTOR", "org-a"), db),
      ).createClass({
        classTitle: "Week 1",
        videoLink: null,
        videoType: "YOUTUBE",
        courseId: "course-a",
        ...input,
      }),
    );
  };
  const foreign = {
    ...course,
    id: "course-b",
    createdBy: { organizationId: "org-b" },
  };

  it("accepts a video the caller uploaded or already manages", async () => {
    const input = { videoType: "HLS", videoId: "v1" };
    expect(
      await create({ video: { uploadedById: "caller", class: [] } }, input),
    ).toBe("OK");
    expect(
      await create(
        { video: { uploadedById: "x", class: [{ course }] } },
        input,
      ),
    ).toBe("OK");
    expect(
      await create(
        { video: { uploadedById: "x", class: [{ course: foreign }] } },
        input,
      ),
    ).toBe("NOT_FOUND");
  });

  it("accepts a folder of the same course or an unused one", async () => {
    const input = { folderId: "f1" };
    const folder = (...ids: string[]) => ({
      folder: { Class: ids.map((courseId) => ({ courseId })) },
    });
    expect(await create(folder("course-a"), input)).toBe("OK");
    expect(await create(folder(), input)).toBe("OK");
    expect(await create(folder("course-b"), input)).toBe("NOT_FOUND");
  });
});

describe("sandbox.getSandboxPageData", () => {
  const attachment = {
    id: "a1",
    courseId: "course-a",
    course,
    class: null,
    attachmentType: "ASSIGNMENT",
  };
  const load = (u: SessionUser, input: object, enrolled = false) => {
    storage.readSandpackTemplate.mockResolvedValue({
      files: { "/App.js": "app", "/solution/App.js": "answer" },
    });
    storage.readSubmission.mockResolvedValue(null);
    return createCallerFactory(sandboxRouter)(
      makeCtx(u, {
        attachment: one(attachment),
        submission: one({
          id: "s1",
          attachmentId: "a1",
          assignment: attachment,
          enrolledUser: { username: "STU", mentorUsername: "MEN" },
        }),
        enrolledUsers: {
          count: vi.fn().mockResolvedValue(0),
          findFirst: vi.fn().mockResolvedValue(enrolled ? { id: "e1" } : null),
        },
      }),
    ).getSandboxPageData({ assignmentId: null, submissionId: null, ...input });
  };
  const paths = (page: Awaited<ReturnType<typeof load>>) =>
    page.allowed
      ? Object.keys(
          (page.assignment?.sandboxTemplate as { files: object }).files,
        )
      : null;

  it("needs access to the assignment", async () => {
    const input = { assignmentId: "a1" };
    expect((await load(user("STUDENT", "org-a"), input)).allowed).toBe(false);
    expect((await load(user("INSTRUCTOR", "org-b"), input)).allowed).toBe(
      false,
    );
    expect(paths(await load(user("STUDENT", "org-a"), input, true))).toEqual([
      "/App.js",
    ]);
    expect(paths(await load(user("INSTRUCTOR", "org-a"), input))).toEqual([
      "/App.js",
      "/solution/App.js",
    ]);
  });

  it("needs access to the submission", async () => {
    const input = { submissionId: "s1" };
    expect((await load(user("INSTRUCTOR", "org-b"), input)).allowed).toBe(
      false,
    );
    expect(
      (await load(user("STUDENT", "org-a", "stu"), input, true)).allowed,
    ).toBe(true);
  });
});

describe("people lists for a caller without an organisation", () => {
  it("chat search and coding profiles stay on the caller", async () => {
    const db = {
      user: { findMany: vi.fn().mockResolvedValue([]) },
      profile: { findMany: vi.fn().mockResolvedValue([]) },
    };
    const ctx = makeCtx(user("INSTRUCTOR", null), db);
    await createCallerFactory(chatRouter)(ctx).searchUsers({ query: "" });
    await createCallerFactory(codingPlatformsRouter)(
      ctx,
    ).getOrgCodingProfiles();

    expect(db.user.findMany.mock.calls[0]?.[0]).toMatchObject({
      where: { AND: [{ id: "caller" }] },
    });
    expect(db.profile.findMany.mock.calls[0]?.[0]).toMatchObject({
      where: { user: { AND: [{ id: "caller" }] } },
    });
  });
});
