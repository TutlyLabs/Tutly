// @vitest-environment happy-dom
import { act, useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useEditorText, type TextEditor } from "./useEditorText";

class FakeEditor implements TextEditor {
  onChange: (text?: string) => void = () => undefined;
  constructor(public text: string) {}
  getValue = () => this.text;
  getModel = () => ({ getFullModelRange: () => null });
  pushUndoStop = () => undefined;
  setValue = (text: string) => {
    this.text = text;
    this.onChange(text);
  };
  executeEdits = (_: string, edits: unknown[]) =>
    this.setValue((edits as { text: string }[])[0]!.text);
  type = (key: string) => this.setValue(this.text + key);
}

describe("text in the editor", () => {
  let root: Root;
  let editor: FakeEditor;
  let sent: string[];

  function Pane({ value, readOnly }: { value: string; readOnly: boolean }) {
    const { onMount, onChange } = useEditorText(value, readOnly, (text) =>
      sent.push(text),
    );
    useEffect(() => {
      editor.onChange = onChange;
    });
    useEffect(() => onMount(editor), [onMount]);
    return null;
  }
  const show = (value: string, readOnly = false) =>
    act(async () => root.render(<Pane value={value} readOnly={readOnly} />));

  beforeEach(async () => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    editor = new FakeEditor("");
    sent = [];
    root = createRoot(document.createElement("div"));
    await show("");
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    vi.unstubAllGlobals();
  });

  it("keeps every letter when the page answers late", async () => {
    editor.type("a");
    editor.type("b");
    await show("a");
    editor.type("c");
    await show("ab");
    await show("abc");
    expect(editor.text).toBe("abc");
    expect(sent).toEqual(["a", "ab", "abc"]);
  });

  it("takes over a text from outside without sending it back", async () => {
    editor.type("a");
    await show("a");
    await show("start again");
    expect(editor.text).toBe("start again");
    expect(sent).toEqual(["a"]);
  });

  it("takes over a text it once sent itself", async () => {
    editor.type("a");
    editor.type("b");
    await show("ab");
    await show("a");
    expect(editor.text).toBe("a");
  });

  it("shows what changed while the editor was still loading", async () => {
    await act(async () => root.unmount());
    root = createRoot(document.createElement("div"));
    editor = new FakeEditor("old");
    await show("new");
    expect(editor.text).toBe("new");
  });

  it("follows the page in a protected file and sends nothing", async () => {
    await show("", true);
    await show("fixed by the teacher", true);
    editor.type("!");
    expect(sent).toEqual([]);
    expect(editor.getValue()).toBe("fixed by the teacher!");
  });
});
