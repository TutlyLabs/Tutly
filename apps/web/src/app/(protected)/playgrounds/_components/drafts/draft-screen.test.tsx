// @vitest-environment happy-dom
import { useSandpack } from "@codesandbox/sandpack-react";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { SessionUser } from "@/lib/auth";
import type { DraftFiles, ServerDraft } from "@/lib/drafts/keeper";

import { SandboxWrapper } from "../../sandbox/_components/SandboxWrapper";
import Playground from "../Playground";

/** The drafts API for one student. */
const server = vi.hoisted(() => ({
  isOn: true,
  isDown: false,
  draft: null as ServerDraft | null,
  saves: [] as DraftFiles[],
}));

vi.mock("@/trpc/react", () => {
  const answer = <T,>(value: () => T) =>
    server.isDown
      ? Promise.reject(new Error("offline"))
      : Promise.resolve(value());
  const drafts = {
    get: {
      query: () => answer(() => ({ isOn: server.isOn, draft: server.draft })),
    },
    save: {
      mutate: (input: { files: DraftFiles; basedOn: number | null }) =>
        answer(() => {
          const version = server.draft?.version ?? null;
          const savedAt = new Date();
          if (version !== input.basedOn)
            return { status: "OUTDATED", version: version ?? 0, savedAt };
          server.saves.push(input.files);
          const { files } = input;
          server.draft = { files, version: (version ?? 0) + 1, savedAt };
          return { status: "SAVED", version: server.draft.version, savedAt };
        }),
    },
  };
  const list = { invalidate: () => Promise.resolve() };
  const utils = { client: { drafts }, drafts: { list } };
  return { api: { useUtils: () => utils } };
});
vi.mock("next-themes", () => ({
  useTheme: () => ({ resolvedTheme: "light" }),
}));
vi.mock("@/hooks/use-bundler-url", () => ({ useBundlerUrl: () => undefined }));
vi.mock("../SubmitAssignment", () => ({ default: () => null }));
vi.mock("../../sandbox/_components/SandboxHeader", async () => {
  const { DraftStatus } = await import("./DraftStatus");
  return { SandboxHeader: () => <DraftStatus projectName="test" /> };
});
vi.mock("../ide/IDEHeader", () => ({
  default: ({ rightSlot }: { rightSlot: ReactNode }) => rightSlot,
}));
vi.mock("../ide/IDEShell", async () => {
  const { DraftSync } = await import("./DraftSync");
  return {
    default: function Editor({ topBar }: { topBar?: ReactNode }) {
      const { sandpack } = useSandpack();
      return (
        <>
          {topBar}
          <DraftSync />
          {Object.entries(sandpack.files).map(([path, file]) => (
            <textarea
              key={path}
              title={path}
              value={file.code}
              onChange={(event) =>
                sandpack.updateFile(path, event.target.value)
              }
            />
          ))}
        </>
      );
    },
  };
});

const user = { id: "u1", role: "STUDENT" } as unknown as SessionUser;
const html = (
  <Playground currentUser={user} draftPlace={{ template: "html-css-js" }} />
);
const sandbox = (template: string, assignment: object | null = null) => (
  <SandboxWrapper
    template={template}
    templateName="Test"
    canEditTemplate={false}
    isEditingTemplate={false}
    assignmentId={assignment ? "a1" : null}
    assignment={assignment as never}
    currentUser={user}
  />
);

describe("the playground with drafts", () => {
  let root: Root;

  const open = async (page: ReactNode) => {
    const container = document.createElement("div");
    document.body.replaceChildren(container);
    root = createRoot(container);
    await act(async () => root.render(page));
  };
  const close = () => act(async () => root.unmount());
  const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
  const file = (path: string) =>
    document.querySelector<HTMLTextAreaElement>(`textarea[title="${path}"]`);
  const type = (path: string, code: string) =>
    act(async () => {
      const setter = Object.getOwnPropertyDescriptor(
        HTMLTextAreaElement.prototype,
        "value",
      )!.set!;
      setter.call(file(path), code);
      file(path)!.dispatchEvent(new Event("input", { bubbles: true }));
    });
  const openMenu = () =>
    act(async () => {
      document
        .querySelector("[aria-haspopup=menu]")!
        .dispatchEvent(
          new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
        );
    });
  const choose = (label: string) =>
    act(async () =>
      [...document.querySelectorAll<HTMLElement>("[role=menuitem]")]
        .find((item) => item.textContent === label)!
        .click(),
    );
  const text = () => document.body.textContent;

  beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    vi.useFakeTimers({ now: new Date("2026-12-16T10:00:00Z") });
    localStorage.clear();
    sessionStorage.clear();
    Object.assign(server, { isOn: true, isDown: false, draft: null });
    server.saves = [];
  });
  afterEach(async () => {
    await close();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("changes nothing where drafts are switched off", async () => {
    server.isOn = false;
    await open(html);
    await type("/index.html", "typed");
    await wait(60_000);
    expect(server.saves).toEqual([]);
    expect(localStorage.length).toBe(0);
    expect(text()).not.toContain("Save");
  });

  it("saves nothing until something is typed", async () => {
    await open(html);
    expect(text()).toContain("Saves as you type");
    await wait(60_000);
    expect(server.saves).toEqual([]);
  });

  it("saves what was typed and opens with it again", async () => {
    await open(html);
    await type("/index.html", "<h1>Mine</h1>");
    await wait(2_500);
    expect(text()).toContain("Saved");
    expect(server.saves).toHaveLength(1);
    expect(server.saves[0]?.["/index.html"]).toBe("<h1>Mine</h1>");
    await close();
    await open(html);
    expect(file("/index.html")?.value).toBe("<h1>Mine</h1>");
    await wait(60_000);
    expect(server.saves).toHaveLength(1);
  });

  it("saves on leaving, without waiting for the pause", async () => {
    await open(html);
    await type("/index.html", "last words");
    await close();
    await wait(0);
    expect(server.draft?.files["/index.html"]).toBe("last words");
  });

  it("keeps only the changed files of a framework template", async () => {
    await open(sandbox("react"));
    await wait(60_000);
    expect(server.saves).toEqual([]);
    expect(file("/package.json")).not.toBeNull();
    await type("/App.js", "export default () => 1;");
    await wait(2_500);
    expect(server.saves).toEqual([{ "/App.js": "export default () => 1;" }]);
    await close();
    await open(sandbox("react"));
    expect(file("/App.js")?.value).toBe("export default () => 1;");
    expect(file("/package.json")).not.toBeNull();
    await wait(60_000);
    expect(server.saves).toHaveLength(1);
  });

  it("never saves or brings back what the assignment protects", async () => {
    const assignment = (data: string) => ({
      title: "Task",
      detailsJson: null,
      sandboxTemplate: {
        template: "static",
        files: {
          "/index.html": { code: "start" },
          "/data.js": { code: data },
          "/tests.js": { code: "hidden", hidden: true },
        },
        options: { editableFiles: ["/index.html"] },
      },
    });
    await open(sandbox("static", assignment("old data")));
    await type("/index.html", "answer");
    await wait(2_500);
    expect(server.saves).toEqual([{ "/index.html": "answer" }]);
    await close();
    // The teacher corrects the data meanwhile.
    await open(sandbox("static", assignment("new data")));
    expect(file("/index.html")?.value).toBe("answer");
    expect(file("/data.js")?.value).toBe("new data");
    expect(file("/tests.js")?.value).toBe("hidden");
  });

  it("goes on without a connection and catches up", async () => {
    await open(html);
    server.isDown = true;
    await type("/index.html", "on the train");
    await wait(2_500);
    expect(text()).toContain("Saved on this device");
    server.isDown = false;
    await act(async () => window.dispatchEvent(new Event("online")));
    await wait(0);
    expect(server.draft?.files["/index.html"]).toBe("on the train");
    expect(text()).not.toContain("on this device");
  });

  it("lets the student choose between two versions, and change their mind", async () => {
    await open(html);
    server.draft = {
      files: { "/index.html": "from the lab" },
      version: 7,
      savedAt: new Date(),
    };
    await type("/index.html", "from home");
    await wait(2_500);
    expect(text()).toContain("Changed in another tab");
    expect(server.draft.files["/index.html"]).toBe("from the lab");

    await openMenu();
    expect(text()).toContain("Both versions are safe");
    await choose("Open the other one");
    expect(file("/index.html")?.value).toBe("from the lab");
    expect(text()).not.toContain("another tab");
    // Files that only existed in the version that was left are gone.
    expect(file("/index.js")).toBeNull();
    await type("/index.html", "from the lab, and more");
    await wait(2_500);
    expect(server.draft.files["/index.html"]).toBe("from the lab, and more");

    // The version that was left is still there, long after the message.
    await wait(60_000);
    await openMenu();
    await choose("Back to the version before");
    expect(file("/index.html")?.value).toBe("from home");
    expect(file("/index.js")).not.toBeNull();
    await wait(2_500);
    expect(server.draft.files["/index.html"]).toBe("from home");
  });
});
