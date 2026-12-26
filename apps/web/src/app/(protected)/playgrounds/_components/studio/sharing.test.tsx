// @vitest-environment happy-dom
import { useSandpack } from "@codesandbox/sandpack-react";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { SessionUser } from "@/lib/auth";

import { useIDE } from "../ide/ideStore";
import PreviewPane from "../ide/PreviewPane";
import Playground from "../Playground";
import { type Studio, StudioBar } from "./StudioBar";

const calls = vi.hoisted(() => ({
  made: [] as unknown[],
  went: [] as string[],
  hasDrafts: true,
  bundlers: [] as unknown[],
}));

vi.mock("@/trpc/react", () => {
  const mutation =
    (name: string, answer: unknown) =>
    (options: { onSuccess?: (answer: unknown, input: unknown) => void }) => ({
      isPending: false,
      isSuccess: false,
      mutate: (input: unknown) => {
        calls.made.push([name, input]);
        options.onSuccess?.(answer, input);
      },
    });
  const list = { invalidate: () => Promise.resolve() };
  const draft = {
    files: { "/index.html": "<h1>Shop</h1>" },
    version: 1,
    savedAt: new Date(),
    shareId: null,
  };
  const get = { query: () => Promise.resolve({ isOn: true, draft }) };
  const features = () => [
    {
      courseId: "c1",
      features: calls.hasDrafts ? ["engagement.playgroundDrafts"] : [],
    },
  ];
  return {
    api: {
      useUtils: () => ({ client: { drafts: { get } }, drafts: { list } }),
      drafts: {
        share: { useMutation: mutation("share", { shareId: "abc" }) },
        unshare: { useMutation: mutation("unshare", { ok: true }) },
        save: { useMutation: mutation("save", {}) },
      },
      features: { mine: { useQuery: () => ({ data: features() }) } },
      assignments: {
        getAssignmentDetailsForSubmission: {
          useQuery: (_: unknown, { enabled }: { enabled: boolean }) =>
            enabled ? { data: { assignment: { title: "Shop" } } } : {},
        },
      },
    },
  };
});
vi.mock("next-themes", () => ({
  useTheme: () => ({ resolvedTheme: "light" }),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: (to: string) => calls.went.push(to) }),
}));
vi.mock("@/lib/use-look", () => ({ useLook: () => "new" }));
vi.mock("@/hooks/use-bundler-url", () => ({
  useBundlerUrl: (how: unknown) => void calls.bundlers.push(how),
}));
vi.mock("../SubmitAssignment", () => ({ default: () => null }));
vi.mock("../ide/IDEShell", () => ({
  default: function Editor({ studio }: { studio: Studio }) {
    const { sandpack } = useSandpack();
    const { active, visible } = useIDE().state.sidebar;
    return (
      <>
        <nav>{visible && active}</nav>
        <StudioBar studio={studio}>{studio.action}</StudioBar>
        <PreviewPane template="static" isClosed={studio.isClosed} />
        <button
          onClick={() => sandpack.updateFile("/index.html", "<h1>Mine</h1>")}
        >
          write
        </button>
      </>
    );
  },
}));

const user = { id: "u1", role: "STUDENT" } as unknown as SessionUser;

describe("a playground by link", () => {
  let root: Root;
  const open = async (page: ReactNode) => {
    const container = document.createElement("div");
    document.body.replaceChildren(container);
    root = createRoot(container);
    await act(async () => root.render(page));
  };
  const button = (words: string) =>
    [...document.querySelectorAll("button")].find(
      ({ textContent }) => textContent === words,
    );
  const mayDo = () => document.querySelector("iframe")!.getAttribute("sandbox");
  const press = (words: string) =>
    act(async () => {
      button(words)!.click();
    });

  beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    Object.assign(calls, {
      made: [],
      went: [],
      bundlers: [],
      hasDrafts: true,
    });
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    vi.unstubAllGlobals();
  });

  it("is made for practice, and taken back", async () => {
    const place = { template: "react", name: "a1" };
    await open(<Playground currentUser={user} draftPlace={place} />);
    expect(document.querySelector("nav")!.textContent).toBe("files");
    await press("Share");
    expect(calls.made).toEqual([]);
    expect(mayDo()).toContain("allow-modals allow-popups");
    expect(calls.bundlers[0]).toEqual({ isClosed: false });
    await press("Make a link");
    const link = document.querySelector<HTMLInputElement>("[aria-label=Link]");
    expect(link!.value).toMatch(/\/playgrounds\/shared\?id=abc$/);
    await press("Stop sharing");
    expect(button("Make a link")).toBeDefined();
    expect(calls.made).toEqual([
      ["share", { place }],
      ["unshare", { place }],
    ]);
  });

  it("is never offered for an assignment, which opens with its text", async () => {
    const place = { assignmentId: "a1" };
    await open(
      <Playground currentUser={user} assignmentId="a1" draftPlace={place} />,
    );
    expect(document.querySelector("header")!.textContent).toContain("Shop");
    expect(document.querySelector("nav")!.textContent).toBe("assignment");
    expect(button("Share")).toBeUndefined();
  });

  it("does not promise a copy to whoever cannot keep one", async () => {
    calls.hasDrafts = false;
    await open(
      <Playground
        currentUser={user}
        template="react"
        initialFiles={{ "/index.html": "<h1>Theirs</h1>" }}
        shared={{ template: "react", title: "Theirs", by: "Karthik" }}
      />,
    );
    await press("write");
    expect(button("Make a copy")).toBeUndefined();
    expect(document.body.textContent).toContain("Your changes are not kept");
  });

  it("belongs to somebody else until it is copied, with every change", async () => {
    await open(
      <Playground
        currentUser={user}
        template="react"
        initialFiles={{ "/index.html": "<h1>Theirs</h1>" }}
        shared={{ template: "react", title: "Theirs", by: "Karthik" }}
      />,
    );
    expect(document.body.textContent).toContain("By Karthik");
    // No window of theirs can ask for a password.
    expect(mayDo()).toBe("allow-scripts allow-forms");
    expect(calls.bundlers[0]).toEqual({ isClosed: true });
    expect(button("Share")).toBeUndefined();
    await press("write");
    expect(document.body.textContent).toContain("to keep your changes");
    await press("Make a copy");
    const [[name, input]] = calls.made as [string, Record<string, unknown>][];
    expect(name).toBe("save");
    expect(input).toMatchObject({
      place: { template: "react" },
      files: { "/index.html": "<h1>Mine</h1>" },
      basedOn: null,
    });
    // Files of the template itself are not part of anybody's draft.
    expect(Object.keys(input.files as object)).toEqual(["/index.html"]);
    expect(calls.went[0]).toMatch(
      /^\/playgrounds\/sandbox\?template=react&name=React&draft=[a-z0-9]{10}$/,
    );
  });
});
