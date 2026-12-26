import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const SOURCE = path.resolve(import.meta.dirname, "..");

/** They name a role, and let nobody in or out. */
const ONLY_WORDS = ["components/portfolio/line.ts"];

const files = readdirSync(SOURCE, { recursive: true, encoding: "utf8" })
  .filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file))
  .map((file) => file.split(path.sep).join("/"))
  .filter((file) => !ONLY_WORDS.includes(file));

describe("the pages of staff", () => {
  it("ask whether somebody runs courses, so that an admin of the college may too", () => {
    const alone = files.filter((file) =>
      /[!=]==? "INSTRUCTOR"/.test(
        readFileSync(path.join(SOURCE, file), "utf8"),
      ),
    );
    expect(alone).toEqual([]);
  });
});
