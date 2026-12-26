// @vitest-environment happy-dom
import { useSandpack } from "@codesandbox/sandpack-react";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { SessionUser } from "@/lib/auth";

import Playground from "./_components/Playground";
import { SandboxWrapper } from "./sandbox/_components/SandboxWrapper";

const theme = vi.hoisted(() => ({ resolvedTheme: "light" }));

vi.mock("next-themes", () => ({ useTheme: () => theme }));
vi.mock("@/trpc/react", () => {
  const get = {
    query: () => Promise.resolve({ isOn: false, draft: null }),
  };
  const utils = { client: { drafts: { get } } };
  return { api: { useUtils: () => utils } };
});
vi.mock("@/hooks/use-bundler-url", () => ({ useBundlerUrl: () => undefined }));
vi.mock("./sandbox/_components/SandboxHeader", () => ({
  SandboxHeader: () => null,
}));
vi.mock("./_components/SubmitAssignment", () => ({ default: () => null }));
vi.mock("./_components/ide/IDEHeader", () => ({ default: () => null }));
vi.mock("./_components/ide/IDEShell", () => ({
  default: function Editor() {
    const { sandpack } = useSandpack();
    return (
      <textarea
        value={sandpack.files["/index.html"]?.code ?? ""}
        onChange={(event) =>
          sandpack.updateFile("/index.html", event.target.value)
        }
      />
    );
  },
}));

const user = { id: "u1", role: "STUDENT" } as unknown as SessionUser;

describe("switching between light and dark", () => {
  let root: Root;

  const render = (node: ReactNode) => act(async () => root.render(node));
  const editor = () => document.querySelector("textarea")!;
  const look = () => document.querySelector(".sp-wrapper")!.className;
  const type = (code: string) =>
    act(async () => {
      Object.getOwnPropertyDescriptor(
        HTMLTextAreaElement.prototype,
        "value",
      )!.set!.call(editor(), code);
      editor().dispatchEvent(new Event("input", { bubbles: true }));
    });

  beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    theme.resolvedTheme = "light";
    const container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    document.body.replaceChildren();
    vi.unstubAllGlobals();
  });

  it.each([
    ["the HTML playground", () => <Playground currentUser={user} />],
    [
      "the sandbox",
      () => (
        <SandboxWrapper
          template="static"
          templateName="Static"
          canEditTemplate={false}
          isEditingTemplate={false}
          assignment={null}
          currentUser={user}
        />
      ),
    ],
  ])("keeps the code in %s", async (_, page) => {
    await render(page());
    await type("<h1>Mine</h1>");
    const light = look();
    theme.resolvedTheme = "dark";
    await render(page());
    expect(editor().value).toBe("<h1>Mine</h1>");
    expect(look()).not.toBe(light);
    // The app hangs its own dark colours on this class.
    expect(look().split(" ")).not.toContain("dark");
  });
});
