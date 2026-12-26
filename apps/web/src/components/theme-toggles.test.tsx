// @vitest-environment happy-dom
import { act } from "react";
import { ThemeProvider } from "next-themes";
import type { Root } from "react-dom/client";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ModeToggle } from "./ModeToggle";
import ThemeToggle from "./ThemeToggle";

type Listener = (query: { matches: boolean }) => void;

const isDark = () => document.documentElement.classList.contains("dark");
const stored = () => localStorage.getItem("theme");

describe.each([
  ["the header", ModeToggle],
  ["the public pages", ThemeToggle],
])("the theme switch of %s", (_, Toggle) => {
  let root: Root;
  let system: { matches: boolean };
  let tell: Set<Listener>;

  const setSystem = (matches: boolean) =>
    act(async () => {
      system.matches = matches;
      tell.forEach((listener) => listener(system));
    });
  const open = () =>
    act(async () =>
      root.render(
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
          <Toggle />
        </ThemeProvider>,
      ),
    );
  const press = () =>
    act(async () => document.querySelector("button")!.click());

  beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    localStorage.clear();
    document.documentElement.className = "";
    document.body.innerHTML = "<div></div>";
    tell = new Set();
    system = Object.assign(
      { matches: false },
      {
        addListener: (listener: Listener) => tell.add(listener),
        removeListener: (listener: Listener) => tell.delete(listener),
      },
    );
    vi.stubGlobal("matchMedia", () => system);
    root = createRoot(document.body.firstElementChild!);
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    vi.unstubAllGlobals();
  });

  it("stores nothing by itself, and follows the system", async () => {
    await open();
    expect([isDark(), stored()]).toEqual([false, null]);
    await setSystem(true);
    expect([isDark(), stored()]).toEqual([true, null]);
  });

  it("stores what somebody chose, and stays with it", async () => {
    await setSystem(true);
    await open();
    await press();
    expect([isDark(), stored()]).toEqual([false, "light"]);
    await setSystem(false);
    await setSystem(true);
    expect([isDark(), stored()]).toEqual([false, "light"]);
    await press();
    expect([isDark(), stored()]).toEqual([true, "dark"]);
  });

  it("keeps what is stored already", async () => {
    localStorage.setItem("theme", "dark");
    await open();
    expect([isDark(), stored()]).toEqual([true, "dark"]);
  });
});
