import { describe, expect, it, vi } from "vitest";

import type { SessionUser } from "@tutly/auth/session";

import type { SessionContext, TRPCContext } from "../trpc";
import { appRouter } from "../root";
import { createCallerFactory } from "../trpc";

vi.mock("@tutly/db", () => ({ db: {} }));
vi.mock("@tutly/storage", () => ({}));

const MEETING = "https://meet.example.com/abc";
const RECORDING = "https://drive.google.com/file/d/1AbC/view";

const live = {
  courseId: "course-1",
  classTitle: "Joins",
  classType: "LIVE",
  liveProvider: "GOOGLE_MEET",
  startTime: "2026-12-17T13:00:00.000Z",
  endTime: "2026-12-17T14:00:00.000Z",
  meetingUrl: MEETING,
} as const;

function setup(video: { videoType: string; videoLink: string | null }) {
  const db = {
    course: {
      findUnique: vi.fn().mockResolvedValue({
        id: "course-1",
        createdById: "teacher-1",
        createdBy: { organizationId: "org-1" },
        courseAdmins: [],
      }),
    },
    chatGroup: { findFirst: vi.fn().mockResolvedValue(null) },
    video: { update: vi.fn() },
    $executeRaw: vi.fn(),
    class: {
      findUnique: vi.fn().mockResolvedValue({
        id: "class-1",
        courseId: "course-1",
        videoId: "video-1",
        classType: "LIVE",
        meetingUrl: MEETING,
        video: { id: "video-1", ...video },
      }),
      create: vi.fn().mockResolvedValue({ id: "class-1" }),
      update: vi.fn().mockResolvedValue({ id: "class-1" }),
    },
  };
  const user = {
    id: "teacher-1",
    username: "teacher-1",
    role: "INSTRUCTOR",
    organizationId: "org-1",
    organization: { id: "org-1" },
    adminForCourses: [],
  } as unknown as SessionUser;
  const caller = createCallerFactory(appRouter)({
    db: db as unknown as TRPCContext["db"],
    session: { user, session: {} } as unknown as SessionContext,
    token: null,
    source: "test",
    headers: new Headers(),
    authMethod: "session",
  });
  return { db, caller };
}

const empty = { videoType: "DRIVE", videoLink: null } as const;
const older = { videoType: "ZOOM", videoLink: MEETING } as const;
const recorded = { videoType: "DRIVE", videoLink: RECORDING } as const;

describe("creating a live class", () => {
  it.each([
    ["the meeting link as nothing", MEETING, null],
    ["a recording", RECORDING, RECORDING],
  ])("stores %s", async (_, videoLink, stored) => {
    const { db, caller } = setup(empty);
    await caller.classes.createClass({
      ...live,
      videoLink,
      videoType: "DRIVE",
    });
    expect(db.class.create.mock.lastCall?.[0]).toMatchObject({
      data: { video: { create: { videoLink: stored } } },
    });
  });
});

describe("editing a live class", () => {
  it("adds a recording", async () => {
    const { db, caller } = setup(older);
    await caller.classes.updateClass({
      ...live,
      classId: "class-1",
      ...recorded,
    });
    expect(db.video.update).toHaveBeenCalledWith({
      where: { id: "video-1" },
      data: recorded,
    });
  });

  it("clears a meeting link that was stored as the recording", async () => {
    const { db, caller } = setup(older);
    await caller.classes.updateClass({
      ...live,
      classId: "class-1",
      ...older,
    });
    expect(db.video.update.mock.lastCall?.[0]).toMatchObject({
      data: { videoLink: null },
    });
  });

  it("keeps the recording when an open older page sends the meeting link", async () => {
    const { db, caller } = setup(recorded);
    await caller.classes.updateClass({
      ...live,
      classId: "class-1",
      ...older,
    });
    expect(db.video.update).not.toHaveBeenCalled();
  });
});
