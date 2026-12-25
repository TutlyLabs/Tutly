import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { expect, it } from "vitest";

const ROOT = path.resolve(import.meta.dirname, "..");
const script = readFileSync(path.join(ROOT, "scripts/build-cap.mjs"), "utf8");
const LEFT_OUT = [
  .../STASH_PATHS = \[([^\]]+)\]/.exec(script)![1]!.matchAll(/"([^"]+)"/g),
].map((match) => path.join(ROOT, match[1]!));

const isLeftOut = (file: string) =>
  LEFT_OUT.some((folder) => file === folder || file.startsWith(folder + "/"));

it("imports nothing from the folders that the phone app leaves out", () => {
  expect(LEFT_OUT).toContain(path.join(ROOT, "src/app/u"));
  const broken: string[] = [];
  for (const name of readdirSync(path.join(ROOT, "src"), { recursive: true })) {
    const file = path.join(ROOT, "src", String(name));
    if (!/\.tsx?$/.test(file) || isLeftOut(file)) continue;
    const source = readFileSync(file, "utf8");
    for (const [, from] of source.matchAll(
      /(?:from|import)\s*\(?\s*["']((?:@\/|\.)[^"']+)["']/g,
    )) {
      const target = from!.startsWith("@/")
        ? path.join(ROOT, "src", from!.slice(2))
        : path.resolve(path.dirname(file), from!);
      if (isLeftOut(target))
        broken.push(`${path.relative(ROOT, file)}: ${from}`);
    }
  }
  expect(broken).toEqual([]);
});
