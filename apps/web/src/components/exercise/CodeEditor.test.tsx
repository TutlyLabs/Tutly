// @vitest-environment happy-dom
import { EditorView } from "@codemirror/view";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import CodeEditor, { type CodeEditorProps } from "./CodeEditor";

let root: Root;
let place: HTMLElement;
let written: string[];
let pasted: { length: number; isBlocked: boolean }[];

const show = (props: Partial<CodeEditorProps>) =>
  act(async () =>
    root.render(
      <CodeEditor
        language="python"
        label="Your code"
        value=""
        onChange={(text) => written.push(text)}
        onPaste={(paste) => pasted.push(paste)}
        {...props}
      />,
    ),
  );
const editor = () =>
  EditorView.findFromDOM(place.querySelector<HTMLElement>(".cm-editor")!)!;
const put = (text: string, userEvent = "input.type") =>
  act(async () =>
    editor().dispatch({
      changes: { from: editor().state.doc.length, insert: text },
      userEvent,
    }),
  );
const text = () => editor().state.doc.toString();

beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  place = document.createElement("div");
  document.body.append(place);
  root = createRoot(place);
  written = [];
  pasted = [];
  await show({});
});
afterEach(async () => {
  await act(async () => root.unmount());
  place.remove();
  vi.unstubAllGlobals();
});

describe("the editor", () => {
  it("helps while it is empty, and only then", async () => {
    await show({ hint: "input() reads a line" });
    expect(place.textContent).toContain("input() reads a line");
    await put("n");
    expect(place.textContent).not.toContain("input() reads a line");
    expect(text()).toBe("n");
  });

  it("keeps every letter when the page answers late", async () => {
    await put("a");
    await put("b");
    await show({ value: "a" });
    await put("c");
    await show({ value: "ab" });
    await show({ value: "abc" });
    expect(text()).toBe("abc");
    expect(written).toEqual(["a", "ab", "abc"]);
  });

  it("takes over what comes from outside", async () => {
    await put("mine");
    await show({ value: "mine" });
    await show({ value: "from another tab" });
    expect(text()).toBe("from another tab");
    // Nobody wrote it here, so it must not be saved as if.
    expect(written).toEqual(["mine"]);
  });

  it("puts words beside a broken line until somebody writes", async () => {
    await show({ value: "for i in x\n    pass" });
    await show({
      value: "for i in x\n    pass",
      marks: [{ line: 1, short: "A colon is missing", isError: true }],
    });
    expect(place.textContent).toContain("A colon is missing");
    await put("#");
    expect(place.textContent).not.toContain("A colon is missing");
  });
});

describe("text from somewhere else", () => {
  const LONG = "import sys\nprint(sum(map(int, sys.stdin.read().split())))";

  it("is reported, and stays when pasting is allowed", async () => {
    await put(LONG, "input.paste");
    expect(text()).toBe(LONG);
    expect(pasted).toEqual([{ length: LONG.length, isBlocked: false }]);
  });

  it("does not come in during a test, however it is put in", async () => {
    await show({ noPaste: true });
    await put(LONG, "input.paste");
    await put(LONG, "input.drop");
    // Some keyboards of phones type the clipboard.
    await put(LONG);
    expect(text()).toBe("");
    expect(pasted.map(({ isBlocked }) => isBlocked)).toEqual([
      true,
      true,
      true,
    ]);
    await put("for i in range(10):");
    expect(text()).toBe("for i in range(10):");
  });

  it("may be moved within the editor during a test", async () => {
    await show({ noPaste: true });
    await put("total = 1");
    await act(async () => {
      editor().dispatch({ selection: { anchor: 0, head: 9 } });
      editor().contentDOM.dispatchEvent(new Event("copy", { bubbles: true }));
    });
    await put("\n", "input");
    await put("total = 1", "input.paste");
    expect(text()).toBe("total = 1\ntotal = 1");
    expect(pasted).toEqual([]);
  });
});
