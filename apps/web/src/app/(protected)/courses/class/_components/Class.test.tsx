import type { ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const query = vi.hoisted(() => ({
  data: {} as Record<string, unknown>,
  invalidate: vi.fn(),
  mutations: {} as Record<string, { onSuccess?: () => unknown }>,
}));

vi.mock("@/trpc/react", () => {
  const procedure = (path: string) => ({
    useQuery: () => ({ data: query.data[path], refetch: vi.fn() }),
    useMutation: (options = {}) => {
      query.mutations[path] = options;
      return { mutateAsync: vi.fn() };
    },
    invalidate: (...args: unknown[]) => query.invalidate(path, ...args),
  });
  const router = (name: string) =>
    new Proxy({}, { get: (_, key) => procedure(`${name}.${String(key)}`) });
  const client = new Proxy({}, { get: (_, key) => router(String(key)) });
  return {
    api: new Proxy(
      {},
      {
        get: (_, key) =>
          key === "useUtils" ? () => client : router(String(key)),
      },
    ),
  };
});
vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));
vi.mock("@/components/editor/RichTextEditor", () => ({
  default: () => <div>notes editor</div>,
}));
vi.mock("./videoEmbeds/VideoPlayer", () => ({
  default: ({ videoId }: { videoId: string }) => <div>player {videoId}</div>,
}));
vi.mock("./videoEmbeds/HlsVideoPlayer", () => ({
  default: () => <div>upload player</div>,
}));
vi.mock("./LiveClassBanner", () => ({ default: () => <div>live banner</div> }));
vi.mock("./EditClassDialog", () => ({ default: () => null }));
vi.mock("./NewAssignments", () => ({ default: () => null }));
vi.mock("./LinkAssignmentDialog", () => ({ default: () => null }));
vi.mock("./AttendanceIndicator", () => ({ default: () => null }));
vi.mock("./StudentAttendanceIndicator", () => ({ default: () => null }));

import Class from "./Class";

const hour = 3_600_000;
const recorded = {
  id: "class-1",
  title: "Joins",
  createdAt: new Date(),
  attachments: [],
  classType: "RECORDED",
  startTime: null,
  endTime: null,
  meetingUrl: null,
  video: {
    id: "video-1",
    videoType: "YOUTUBE",
    videoLink: "https://www.youtube.com/watch?v=aqz-KE-bpKQ",
    status: "READY",
    hlsPlaylistUrl: null,
  },
};
const live = (startsIn: number, video: object = {}) => ({
  ...recorded,
  classType: "LIVE",
  startTime: new Date(Date.now() + startsIn * hour),
  endTime: new Date(Date.now() + (startsIn + 1) * hour),
  meetingUrl: "https://meet.example.com/abc",
  video: { ...recorded.video, ...video },
});

function render(classDetails: object, note?: object | null) {
  query.data = {
    "classes.getClassDetails": classDetails,
    "notes.getNote": note,
  };
  return renderToStaticMarkup(
    <Class
      courseId="course-1"
      classId="class-1"
      currentUser={
        { id: "user-1", role: "STUDENT" } as ComponentProps<
          typeof Class
        >["currentUser"]
      }
    />,
  );
}

beforeEach(() => {
  query.invalidate.mockClear();
});

describe("class notes", () => {
  it("opens an empty editor when there is no note yet", () => {
    const page = render(recorded, null);
    expect(page).toContain("notes editor");
    expect(page).not.toContain("Loading notes");
  });

  it("keeps the editor closed until it knows whether there is a note", () => {
    expect(render(recorded, undefined)).toContain("Loading notes");
  });

  it("loads the saved note again on the next visit", async () => {
    render(recorded, null);
    await query.mutations["notes.updateNote"]?.onSuccess?.();
    expect(query.invalidate).toHaveBeenCalledWith(
      "notes.getNote",
      { userId: "user-1", objectId: "class-1" },
      { refetchType: "none" },
    );
  });
});

describe("a live class", () => {
  it("shows its recording once it has ended", () => {
    const page = render(live(-3));
    expect(page).toContain("player aqz-KE-bpKQ");
    expect(page).not.toContain("live banner");
  });

  it("shows an upload that is still being prepared", () => {
    const upload = { videoType: "HLS", videoLink: null, status: "PROCESSING" };
    expect(render(live(-3, upload))).toContain("upload player");
  });

  it.each([
    ["before it starts", 2, {}],
    ["while it runs", -0.5, {}],
    ["after it ended without a video", -3, { videoLink: null }],
    [
      "when the video is only the meeting link",
      -3,
      { videoType: "ZOOM", videoLink: "https://meet.example.com/abc" },
    ],
  ])("keeps the banner %s", (_, startsIn, video) => {
    expect(render(live(startsIn, video))).toContain("live banner");
  });
});
