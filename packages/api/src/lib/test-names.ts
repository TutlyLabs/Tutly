import { z } from "zod";

import type { SandpackTemplate } from "./template-policy";
import { isHiddenFromStudent, isTestPath } from "./template-policy";

const MAX_LENGTH = 120;
const KIND =
  "assignment|challenge|day|exercise|lab|lecture|lesson|module|practice|problem|project|question|session|step|task|test|week";
/** "Assignment 3.4:", "Task 1 -", "Assignment:", but not "Test your code". */
const LEAD = new RegExp(
  `^(?:${KIND}) ?(?:#? ?\\d{1,4}(?:\\.\\d{1,4})*(?![\\w.])[ :.)-]*|[:-] ?)`,
  "i",
);
const EMPTY_WORDS = new Set(
  `a all and app basic case cases check checks component describe file final for hidden homework index main my of page sample spec suite test testing tests the todo unit visible ${KIND.replace(/\|/g, " ")}`.split(
    " ",
  ),
);

/** The part of a title that says what it is about, or `null`. */
export function realName(title: string): string | null {
  const plain = title.replace(/[\s–—_]+/g, (gap) =>
    /[–—]/.test(gap) ? " - " : " ",
  );
  const name = plain.trim().replace(LEAD, "").trim().slice(0, MAX_LENGTH);
  const words = name.toLowerCase().match(/\p{L}{2,}/gu) ?? [];
  return words.some((word) => !EMPTY_WORDS.has(word)) ? name : null;
}

const testNamesSchema = z.object({
  /** What the assignment is about, from the groups. */
  topics: z.array(z.string()),
  /** The tests as they are written, in order. */
  tests: z.array(z.string()),
});
export type TestNames = z.infer<typeof testNamesSchema>;

const MAX_TESTS = 50;

const CALL =
  /(?<![.\w$])(describe|it|test)(?:\.(?:only|skip))?\(\s{0,20}(["'`])((?:(?!\2)[^\n\\]|\\.){1,200})\2/g;

function titlesIn(code: string) {
  const titles = [...code.matchAll(CALL)]
    .map(([, call, , title]) => ({
      isGroup: call === "describe",
      title: title!.replace(/\\(.)/g, "$1").trim(),
    }))
    .filter(({ title }) => title && !title.includes("${"));
  return {
    group: titles.find(({ isGroup }) => isGroup)?.title ?? "",
    tests: titles.filter(({ isGroup }) => !isGroup).map(({ title }) => title),
  };
}

/**
 * The names in the test files that students can open: the name of a hidden test
 * never leaves here.
 */
export function testNamesOf(template: SandpackTemplate): TestNames {
  const meta = (template.fileMeta ?? {}) as Record<
    string,
    { hidden?: boolean } | undefined
  >;
  const files = Object.entries(template.files ?? {}).flatMap(([path, file]) => {
    const isHidden =
      isHiddenFromStudent(path, file) ||
      path.toLowerCase().split("/").includes("__hidden__") ||
      meta[path]?.hidden === true;
    if (isHidden || !isTestPath(path)) return [];
    const code = typeof file === "string" ? file : (file.code ?? "");
    const lines = code
      .split("\n")
      .filter((line) => !/^(?:\/\/|\/\*|\*)/.test(line.trimStart()));
    return titlesIn(lines.join("\n"));
  });
  const topics = files.flatMap(({ group }) => realName(group) ?? []);
  const tests = files.flatMap((file) => file.tests);
  return {
    topics: [...new Set(topics)],
    tests: [...new Set(tests)].slice(0, MAX_TESTS),
  };
}

/** The stored value of `Attachment.testNames`. */
export const readTestNames = (stored: unknown): TestNames =>
  testNamesSchema.safeParse(stored).data ?? { topics: [], tests: [] };

const NUMBER_ONLY = new RegExp(
  `^(?:(?:class|${KIND})[ _#.-]*)?\\d{1,4}(?:[.-]\\d{1,4})*$`,
  "i",
);

/** A name for a class that has only a number and is about one thing. */
export const topicOfClass = (title: string, topics: readonly string[]) =>
  NUMBER_ONLY.test(title.trim()) && topics.length === 1 ? topics[0]! : null;
