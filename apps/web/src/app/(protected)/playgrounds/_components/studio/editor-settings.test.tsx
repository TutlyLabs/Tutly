// @vitest-environment happy-dom
import { act, useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import {
  DEFAULT_PREFS,
  getEditorPrefs,
  setEditorPrefs,
} from "../ide/editorPrefs";
import { IDEProvider, useIDE } from "../ide/ideStore";
import { EditorSettings } from "./EditorSettings";

const theme = vi.hoisted(() => ({ resolvedTheme: "light", setTheme: vi.fn() }));
vi.mock("next-themes", () => ({ useTheme: () => theme }));

let ide: ReturnType<typeof useIDE>;
const Look = () => {
  const now = useIDE();
  useEffect(() => {
    ide = now;
  });
  return null;
};

let root: Root;
const find = (name: string) => {
  const label = [...document.querySelectorAll("label")].find(
    (one) => one.textContent === name,
  );
  return label
    ? document.getElementById(label.htmlFor)!
    : [...document.querySelectorAll("button")].find(
        (one) => (one.getAttribute("aria-label") ?? one.textContent) === name,
      )!;
};
const press = (name: string) => act(async () => find(name).click());

beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const place = document.createElement("div");
  document.body.replaceChildren(place);
  root = createRoot(place);
  await act(async () =>
    root.render(
      <IDEProvider>
        <EditorSettings />
        <Look />
      </IDEProvider>,
    ),
  );
});
afterEach(async () => {
  await act(async () => root.unmount());
  vi.unstubAllGlobals();
});

it("has six choices", async () => {
  expect(
    [...document.querySelectorAll("li p")].map((one) => one.textContent),
  ).toEqual([
    "Dark",
    "Letter size",
    "Tab size",
    "Break long lines",
    "Show the result",
    "Open the console",
  ]);
  await press("Dark");
  expect(theme.setTheme).toHaveBeenCalledWith("dark");
  await press("Larger");
  expect(getEditorPrefs().fontSize).toBe(DEFAULT_PREFS.fontSize + 1);
  await press("Break long lines");
  expect(getEditorPrefs().wordWrap).toBe(false);
});

it("keeps what was chosen before, until somebody starts again", async () => {
  await act(async () => {
    setEditorPrefs({ lineHeight: 2, formatOnPaste: false });
    ide.setBottomPosition("editor");
  });
  await press("Smaller");
  await press("Show the result");
  expect(getEditorPrefs()).toMatchObject({
    lineHeight: 2,
    formatOnPaste: false,
  });
  expect(ide.state.preview.visible).toBe(false);
  await press("Start again with ours");
  expect(getEditorPrefs()).toEqual(DEFAULT_PREFS);
  expect(ide.state.preview.visible).toBe(true);
  expect(ide.state.bottomPanel).toMatchObject({
    collapsed: true,
    position: "preview",
  });
});
