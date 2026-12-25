import { describe, expect, it } from "vitest";

import { applyFileMeta, buildTutlyConfigContent } from "./tutlyConfigFile";

const flagsIn = (files: Record<string, { code: string } | string>) =>
  (
    JSON.parse(buildTutlyConfigContent({ files })) as {
      fileMeta?: Record<string, object>;
    }
  ).fileMeta;

describe("the flags of a template", () => {
  const files = {
    "/App.js": "app",
    "/a.test.js": { code: "a", hidden: true },
    "/b.test.js": { code: "b" },
  };

  it("come back unchanged", () => {
    const saved = applyFileMeta(files, flagsIn(files));
    expect(flagsIn(saved)).toEqual({ "/a.test.js": { hidden: true } });
    expect(saved["/App.js"]).toEqual({ code: "app" });
  });

  it("are the ones set in the editor", () => {
    expect(
      applyFileMeta(files, { "/b.test.js": { hidden: true } }),
    ).toMatchObject({
      "/a.test.js": { code: "a" },
      "/b.test.js": { code: "b", hidden: true },
    });
    expect(applyFileMeta(files, undefined)["/a.test.js"]).toEqual({
      code: "a",
    });
  });
});
