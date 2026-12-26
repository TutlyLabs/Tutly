// @vitest-environment happy-dom
import { forceParsing } from "@codemirror/language";
import { EditorView } from "@codemirror/view";
import { act, createRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { signsFor } from "./signs";
import TouchEditor, { type TouchEditorHandle } from "./TouchEditor";

let root: Root;
let place: HTMLElement;
let written: [string, string][];
const handle = createRef<TouchEditorHandle>();

const show = (path: string, value: string, readOnly = false) =>
  act(async () =>
    root.render(
      <TouchEditor
        ref={handle}
        path={path}
        value={value}
        readOnly={readOnly}
        onChange={(at, text) => written.push([at, text])}
      />,
    ),
  );
const editor = () =>
  EditorView.findFromDOM(place.querySelector<HTMLElement>(".cm-editor")!)!;
const text = () => editor().state.doc.toString();
/** At the end, and like a keyboard: the cursor goes along. */
const type = (letters: string) =>
  act(async () => {
    const from = editor().state.doc.length;
    editor().dispatch({
      changes: { from, insert: letters },
      selection: { anchor: from + letters.length },
      userEvent: "input.type",
    });
  });

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  place = document.createElement("div");
  document.body.replaceChildren(place);
  root = createRoot(place);
  written = [];
});
afterEach(async () => {
  await act(async () => root.unmount());
  vi.unstubAllGlobals();
});

describe("the editor for a phone", () => {
  it("keeps every letter when the page answers late", async () => {
    await show("/a.css", "");
    await type("a");
    await type("b");
    await show("/a.css", "a");
    await type("c");
    await show("/a.css", "ab");
    await show("/a.css", "abc");
    expect(text()).toBe("abc");
    expect(written.map(([, code]) => code)).toEqual(["a", "ab", "abc"]);
  });

  it("reads a page with styles and a script inside", async () => {
    const page =
      "<style>\np { color: red }\n</style>\n<script>\nlet a = 1;\n</script>";
    await show("/index.html", page);
    await type("\n<p>");
    expect(text()).toBe(`${page}\n<p>`);
    // Otherwise it colours in small steps, and a busy machine is not done yet.
    act(() => void forceParsing(editor(), editor().state.doc.length, 10_000));
    const words = [...place.querySelectorAll(".cm-line span")];
    expect(words.map((word) => word.textContent)).toContain("let");
  });

  it("has the end of a tag once, also when it is written by hand", async () => {
    await show("/index.html", "");
    const view = editor();
    await act(async () => {
      for (const letter of "<b>Hi</b>") {
        const { from, to } = view.state.selection.main;
        const isTaken = view.state
          .facet(EditorView.inputHandler)
          .some((handle) =>
            handle(view, from, to, letter, () =>
              view.state.update({
                changes: { from, to, insert: letter },
                selection: { anchor: from + 1 },
                userEvent: "input.type",
              }),
            ),
          );
        if (!isTaken)
          view.dispatch({
            changes: { from, to, insert: letter },
            selection: { anchor: from + 1 },
            userEvent: "input.type",
          });
      }
    });
    expect(text()).toBe("<b>Hi</b>");
  });

  it("goes back in one file after a look at another", async () => {
    await show("/a.css", "p {}");
    await type("\nh1 {}");
    await show("/b.js", "let x;");
    expect(text()).toBe("let x;");
    await type("\nlet y;");
    await show("/a.css", "p {}\nh1 {}");
    act(() => handle.current!.undo());
    expect(text()).toBe("p {}");
    expect(written).toEqual([
      ["/a.css", "p {}\nh1 {}"],
      ["/b.js", "let x;\nlet y;"],
      ["/a.css", "p {}"],
    ]);
  });

  it("takes over what comes from outside without sending it back", async () => {
    await show("/a.css", "mine");
    await show("/a.css", "from another device");
    expect(text()).toBe("from another device");
    expect(written).toEqual([]);
  });

  it("puts in signs, but not where nothing may be changed", async () => {
    await show("/index.html", "");
    await type("5 ");
    act(() => handle.current!.insert("<"));
    expect(text()).toBe("5 <");
    act(() => handle.current!.undo());
    expect(text()).toBe("5 ");
    await show("/tests.js", "locked", true);
    act(() => handle.current!.insert(";"));
    expect(text()).toBe("locked");
  });

  it("offers the signs of the language", () => {
    expect(signsFor("/index.html").slice(0, 3)).toEqual(["<", ">", "/"]);
    expect(signsFor("/styles.css")).toContain("{");
    expect(signsFor("/App.tsx")).toContain("`");
  });
});
