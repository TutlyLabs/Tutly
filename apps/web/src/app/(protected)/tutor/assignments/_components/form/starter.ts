import { isTestPath } from "@tutly/api/lib/template-policy";
import { testNamesOf } from "@tutly/api/lib/test-names";

export interface StarterFile {
  path: string;
  code: string;
  /** Students neither see it nor its results by name. */
  isHidden: boolean;
}

const MAX_FILES = 60;
const MAX_BYTES = 256 * 1024;
const IGNORED = /(^|\/)(node_modules|\.git|\.DS_Store)(\/|$)/;

export const isTest = ({ path }: Pick<StarterFile, "path">) => isTestPath(path);

/** The same as what the server finds, so that nobody is surprised later. */
export const namesIn = (files: readonly StarterFile[]) =>
  testNamesOf(templateOf("static", files));

/** What the editor and the runner read. */
export const templateOf = (kind: string, files: readonly StarterFile[]) => ({
  template: kind,
  files: Object.fromEntries(
    files.map(({ path, code, isHidden }) => [
      path,
      isHidden ? { code, hidden: true } : { code },
    ]),
  ),
});

/** The kind of project, from its files. Staff can choose another one. */
export function kindOf(files: readonly StarterFile[]) {
  const own = files.filter((file) => !isTest(file));
  const has = (pattern: RegExp) => own.some(({ path }) => pattern.test(path));
  const isTyped = has(/\.tsx?$/i);
  if (has(/\.svelte$/i)) return "svelte";
  if (has(/\.vue$/i)) return isTyped ? "vue-ts" : "vue";
  if (
    has(/\.[jt]sx$/i) ||
    own.some(({ code }) => /from\s+["']react["']/.test(code))
  )
    return isTyped ? "react-ts" : "react";
  if (isTyped) return "vanilla-ts";
  return has(/\.html?$/i) || !has(/\.[cm]?js$/i) ? "static" : "vanilla";
}

/** A new file takes the place of one with the same path. */
export function withFiles(
  before: readonly StarterFile[],
  added: readonly StarterFile[],
) {
  const files = new Map(before.map((file) => [file.path, file]));
  for (const file of added) files.set(file.path, file);
  return [...files.values()].sort(
    (a, b) =>
      Number(isTest(a)) - Number(isTest(b)) || a.path.localeCompare(b.path),
  );
}

interface Picked {
  name: string;
  size: number;
  webkitRelativePath?: string;
  text: () => Promise<string>;
}

/** Reads what was picked, and says in words what could not be taken. */
export async function readPicked(picked: readonly Picked[]) {
  const files: StarterFile[] = [];
  const refused: string[] = [];
  const wanted = picked.filter(
    ({ name, webkitRelativePath }) => !IGNORED.test(webkitRelativePath || name),
  );
  for (const file of wanted) {
    // Of a folder, the path inside it.
    const path = `/${(file.webkitRelativePath || `x/${file.name}`).split("/").slice(1).join("/")}`;
    if (files.length >= MAX_FILES || file.size > MAX_BYTES) {
      refused.push(file.name);
      continue;
    }
    const code = await file.text();
    if (code.includes("\u0000")) refused.push(file.name);
    else files.push({ path, code, isHidden: false });
  }
  return { files, refused };
}
