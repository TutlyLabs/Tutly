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

const sources = () =>
  readdirSync(path.join(ROOT, "src"), { recursive: true })
    .map((name) => path.join(ROOT, "src", String(name)))
    .filter((file) => /\.tsx?$/.test(file) && !isLeftOut(file))
    .map((file) => ({
      file,
      name: path.relative(ROOT, file),
      source: readFileSync(file, "utf8"),
    }));

it("imports nothing from the folders that the phone app leaves out", () => {
  expect(LEFT_OUT).toContain(path.join(ROOT, "src/app/u"));
  const broken: string[] = [];
  for (const { file, name, source } of sources()) {
    for (const [, from] of source.matchAll(
      /(?:from|import)\s*\(?\s*["']((?:@\/|\.)[^"']+)["']/g,
    )) {
      const target = from!.startsWith("@/")
        ? path.join(ROOT, "src", from!.slice(2))
        : path.resolve(path.dirname(file), from!);
      if (isLeftOut(target)) broken.push(`${name}: ${from}`);
    }
  }
  expect(broken).toEqual([]);
});

it("opens profiles only through profilePath, which knows the phone app", () => {
  const knowing = [
    "src/lib/profile-path.ts",
    "src/app/(protected)/profile/view/page.tsx",
  ];
  const direct = sources()
    .filter(
      ({ name }) => !/\.test\.tsx?$/.test(name) && !knowing.includes(name),
    )
    .filter(({ source }) => /["'`]\/u\//.test(source))
    .map(({ name }) => name);
  expect(direct).toEqual([]);
});
