// @vitest-environment node
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";

import { LOOK_SCRIPT } from "./look";

function run(search: string, stored?: string) {
  const store = new Map(stored ? [["look", stored]] : []);
  const dataset: Record<string, string> = { look: "today" };
  runInNewContext(LOOK_SCRIPT, {
    URLSearchParams,
    location: { search },
    document: { documentElement: { dataset } },
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k),
    },
  });
  return { look: dataset.look, stored: store.get("look") };
}

describe("look switch", () => {
  it("keeps the default when nothing was chosen", () => {
    expect(run("")).toEqual({ look: "today", stored: undefined });
  });
  it("remembers a choice made in the address", () => {
    expect(run("?look=new")).toEqual({ look: "new", stored: "new" });
    expect(run("", "new")).toEqual({ look: "new", stored: "new" });
    expect(run("?look=today", "new")).toEqual({
      look: "today",
      stored: "today",
    });
  });
  it("goes back to the default", () => {
    expect(run("?look=", "new")).toEqual({ look: "today", stored: undefined });
  });
  it("ignores unknown values", () => {
    expect(run("?look=old", "x")).toEqual({ look: "today", stored: "x" });
  });
});
