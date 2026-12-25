// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { InstructorModeProvider } from "../../sandbox/_components/instructorMode";
import {
  TUTLY_CONFIG_PATH,
  buildTutlyConfigContent,
} from "../../sandbox/_components/tutlyConfigFile";
import { useFiles } from "./useFiles";

type Files = Record<string, { code: string; hidden?: boolean }>;

const editor = vi.hoisted(() => ({ files: {} as Files }));

vi.mock("@codesandbox/sandpack-react", () => ({
  useSandpack: () => ({
    sandpack: {
      files: editor.files,
      updateFile: (path: string, code: string) => {
        editor.files = { ...editor.files };
        editor.files[path] = { ...editor.files[path], code };
      },
      deleteFile: (path: string) => {
        const { [path]: _gone, ...left } = editor.files;
        editor.files = left;
      },
    },
  }),
}));

describe("the files of a template", () => {
  let root: Root;
  let files: ReturnType<typeof useFiles>;

  function Tree() {
    files = useFiles({ respectVisibleFiles: false });
    return null;
  }
  const show = (isEditor: boolean) =>
    act(async () =>
      root.render(
        <InstructorModeProvider value={isEditor}>
          <Tree key={Math.random()} />
        </InstructorModeProvider>,
      ),
    );

  beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    const saved: Files = {
      "/App.js": { code: "app" },
      "/tests/final.test.js": { code: "secret", hidden: true },
      "/__hidden__/old.test.js": { code: "secret" },
    };
    editor.files = {
      ...saved,
      [TUTLY_CONFIG_PATH]: { code: buildTutlyConfigContent({ files: saved }) },
    };
    root = createRoot(document.createElement("div"));
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    vi.unstubAllGlobals();
  });

  it("are all listed for staff, with a mark on the hidden ones", async () => {
    await show(true);
    expect(files.paths).toContain("/tests/final.test.js");
    expect([...files.hidden]).toEqual([
      "/tests/final.test.js",
      "/__hidden__/old.test.js",
    ]);
  });

  it("leave the hidden ones out for everyone else", async () => {
    await show(false);
    expect(files.paths).not.toContain("/tests/final.test.js");
    expect(files.listed).not.toContain("/tests/final.test.js");
    expect(files.hidden.size).toBe(0);
  });

  it("stay hidden when they are renamed, moved or copied", async () => {
    await show(true);
    files.renameFile("/tests/final.test.js", "/tests/last.test.js");
    await show(true);
    expect([...files.hidden]).toContain("/tests/last.test.js");

    files.renameFolder("/tests", "/checks");
    await show(true);
    expect([...files.hidden]).toContain("/checks/last.test.js");

    files.duplicateFile("/checks/last.test.js", "/copy.test.js");
    await show(true);
    expect([...files.hidden]).toContain("/copy.test.js");
    expect([...files.hidden]).not.toContain("/App.js");
  });
});
