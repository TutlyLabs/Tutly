// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { IDEProvider, useIDE } from "../ide/ideStore";
import { SideBar } from "./SideBar";

const Beside = () => {
  const { active, visible } = useIDE().state.sidebar;
  return <output>{visible ? active : "closed"}</output>;
};

let root: Root;
const show = (hasAssignment: boolean, restrictFiles: boolean) =>
  act(async () =>
    root.render(
      <IDEProvider>
        <SideBar hasAssignment={hasAssignment} restrictFiles={restrictFiles} />
        <Beside />
      </IDEProvider>,
    ),
  );
const buttons = () => [...document.querySelectorAll("button")];
const press = (name: string) =>
  act(async () =>
    buttons()
      .find((one) => one.textContent === name)!
      .click(),
  );
const beside = () => document.querySelector("output")!.textContent;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const place = document.createElement("div");
  document.body.replaceChildren(place);
  root = createRoot(place);
});
afterEach(async () => {
  await act(async () => root.unmount());
  vi.unstubAllGlobals();
});

it("has a word for each sign, and closes what is open", async () => {
  await show(true, false);
  expect(buttons().map((one) => one.textContent)).toEqual([
    "Exercise",
    "Files",
    "Search",
  ]);
  await press("Exercise");
  expect(beside()).toBe("assignment");
  await press("Exercise");
  expect(beside()).toBe("closed");
  await press("Files");
  expect(beside()).toBe("files");
});

it("offers no files where only the open ones may be changed", async () => {
  await show(true, true);
  expect(buttons().map((one) => one.textContent)).toEqual(["Exercise"]);
});
