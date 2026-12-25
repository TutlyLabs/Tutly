import { TRPCError } from "@trpc/server";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { z } from "zod";

import type { Db } from "@tutly/db";
import type { FakeRedis } from "@tutly/redis/testing";
import { startFakeRedis } from "@tutly/redis/testing";

import type { TRPCContext } from "../trpc";
import { appRouter } from "../root";
import {
  createCallerFactory,
  createTRPCRouter,
  protectedProcedure,
} from "../trpc";
import { COURSE_CHANGES, findAffectedCourses } from "./cache-invalidation";
import { cacheCourseRead } from "./read-cache";

vi.mock("@tutly/db", () => ({ db: {} }));

/** Mutations that no cached course read can show. Add new ones here or there. */
const NO_EFFECT = [
  /^superAdmin\./,
  /^(aiQuery|gemini|sandbox|serviceConnections|deviceTokens|codingPlatforms)\./,
  /^(chat|bookmarks|notes|notifications|holidays|folders|fileupload|videos|oauth|doubts)\./,
  /^(achievements|classQuestions|engagement|features|league|look|mentorDesk|recap)\./,
  /^classPage\.setChapters$/,
  /^live\.(configure|setState|sendMessage|removeMessage|startPoll|closePoll|vote|beat|confirmCode|showCode|askToCorrect)$/,
  /^transcripts\.(update|setVisible|prepare|setTerms|moveToPlayer)$/,
  /^assignments\.(updateWorkspaceConfig|createWorkspaceStarterUpload)$/,
  /^attachments\.updateAttachmentSandboxTemplate$/,
  /^courses\.createCourse$/,
  /^submissions\.(addOverallFeedback|startWorkspace|saveSnapshot|confirmWorkspaceArtifactUpload|getWorkspaceArtifactDownloadUrl)$/,
  /^testRuns\.(enqueueOfficial|rerunAllForAssignment)$/,
  /^users\.(updateUserProfile|createUser|instructor_resetPassword|changePassword|deleteSession|setProfilePublic|updateProfileExtended)$/,
];

describe("COURSE_CHANGES", () => {
  const mutations = Object.entries(appRouter._def.procedures)
    .filter(([, procedure]) => {
      const { type } = (procedure as unknown as { _def: { type: string } })
        ._def;
      return type === "mutation";
    })
    .map(([path]) => path);

  it("accounts for every mutation in the API", () => {
    const undecided = mutations.filter(
      (path) =>
        !(path in COURSE_CHANGES) && !NO_EFFECT.some((rule) => rule.test(path)),
    );
    expect(undecided).toEqual([]);
  });

  it("only names mutations that exist", () => {
    const unknown = Object.keys(COURSE_CHANGES).filter(
      (path) => !mutations.includes(path),
    );
    expect(unknown).toEqual([]);
  });
});

describe("findAffectedCourses", () => {
  it("collects each course once, from every record that is named", async () => {
    const db = {
      class: { findUnique: vi.fn().mockResolvedValue({ courseId: "c1" }) },
      submission: {
        findUnique: vi.fn().mockResolvedValue({
          assignment: { courseId: "c2" },
          enrolledUser: { courseId: "c1" },
        }),
      },
      attachment: { findUnique: vi.fn().mockResolvedValue(null) },
    } as unknown as Db;
    expect(
      await findAffectedCourses(db, {
        course: "c0",
        class: "x",
        submission: "y",
        assignment: "gone",
      }),
    ).toEqual(["c0", "c1", "c2"]);
  });
});

describe("cacheCourseRead", () => {
  let server: FakeRedis;
  const load = vi.fn();
  const mayRead = vi.fn();

  const options = {
    ttlSeconds: 60,
    authorize: async (ctx: TRPCContext) => {
      if (!mayRead(ctx.session?.user?.id)) {
        throw new TRPCError({ code: "FORBIDDEN" });
      }
    },
    courses: ({ courseId }: { courseId: string }) => [courseId],
  };
  const input = z.object({ courseId: z.string(), page: z.number().optional() });
  const router = createTRPCRouter({
    personal: protectedProcedure
      .input(input)
      .use(cacheCourseRead(options))
      .query(() => load() as Promise<string>),
    shared: protectedProcedure
      .input(input)
      .use(cacheCourseRead({ ...options, sharedBy: () => ({}) }))
      .query(() => load() as Promise<string>),
  });

  const as = (id: string, organizationId: string | null = "org-1") =>
    createCallerFactory(router)({
      db: {},
      session: { user: { id, organizationId, role: "INSTRUCTOR" } },
      headers: new Headers(),
    } as unknown as TRPCContext);

  beforeAll(async () => {
    server = await startFakeRedis();
    vi.stubEnv("REDIS_URL", server.url);
  });
  afterAll(async () => {
    vi.unstubAllEnvs();
    await server.stop();
  });
  beforeEach(() => {
    server.data.clear();
    let calls = 0;
    load.mockReset().mockImplementation(async () => `load ${++calls}`);
    mayRead.mockReset().mockReturnValue(true);
  });

  it("checks access before every answer, also from the cache", async () => {
    await as("a").shared({ courseId: "c" });
    expect(await as("b").shared({ courseId: "c" })).toBe("load 1");

    mayRead.mockReturnValue(false);
    await expect(as("b").shared({ courseId: "c" })).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });

  it("keeps entries personal unless sharing is declared", async () => {
    expect(await as("a").personal({ courseId: "c" })).toBe("load 1");
    expect(await as("b").personal({ courseId: "c" })).toBe("load 2");
    expect(await as("a").personal({ courseId: "c" })).toBe("load 1");
  });

  it("never shares across organisations or without one", async () => {
    expect(await as("a", "org-1").shared({ courseId: "c" })).toBe("load 1");
    expect(await as("b", "org-2").shared({ courseId: "c" })).toBe("load 2");
    expect(await as("x", null).shared({ courseId: "c" })).toBe("load 3");
    expect(await as("y", null).shared({ courseId: "c" })).toBe("load 4");
  });

  it("puts the whole input in the key, whatever its order", async () => {
    expect(await as("a").shared({ courseId: "c", page: 1 })).toBe("load 1");
    expect(await as("a").shared({ courseId: "c", page: 2 })).toBe("load 2");
    expect(await as("a").shared({ page: 1, courseId: "c" })).toBe("load 1");
  });

  it("passes failures through and does not store them", async () => {
    load.mockRejectedValueOnce(new TRPCError({ code: "NOT_FOUND" }));
    await expect(as("a").shared({ courseId: "c" })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    expect(await as("a").shared({ courseId: "c" })).toBe("load 1");
  });
});
