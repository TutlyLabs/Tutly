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
  `a all and app basic case cases check checks component describe file final for hidden homework index main my of page sample spec suite test testing tests the todo unit visible ${KIND.replaceAll("|", " ")}`.split(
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

/** Reads "/app.test.ts > Assignment: Fetch users > Task 1: Show a list". */
export function readTestTitle(title: string): {
  topic: string | null;
  test: string | null;
} {
  const parts = title.split(" > ").filter((part) => !isTestPath(part.trim()));
  const test = parts[parts.length - 1] ?? "";
  return {
    topic: parts.length > 1 ? realName(parts[0]!) : null,
    test: realName(test),
  };
}

const GROUP =
  /\bdescribe(?:\.\w{1,20})?\(\s{0,20}(["'`])([^"'`\n\\]{1,200})\1/g;

/**
 * What an assignment is about, from the groups in its test files. Only files
 * that students can open count: the name of a hidden test never leaves here.
 */
export function topicsOf(template: SandpackTemplate): string[] {
  const meta = (template.fileMeta ?? {}) as Record<
    string,
    { hidden?: boolean } | undefined
  >;
  const topics = Object.entries(template.files ?? {}).flatMap(
    ([path, file]) => {
      const isHidden =
        isHiddenFromStudent(path, file) ||
        path.toLowerCase().split("/").includes("__hidden__") ||
        meta[path]?.hidden === true;
      if (isHidden || !isTestPath(path)) return [];
      const code = typeof file === "string" ? file : (file.code ?? "");
      const lines = code
        .split("\n")
        .filter((line) => !/^(?:\/\/|\/\*|\*)/.test(line.trimStart()));
      return [...lines.join("\n").matchAll(GROUP)]
        .slice(0, 1)
        .flatMap(([, , title]) => realName(title ?? "") ?? []);
    },
  );
  return [...new Set(topics)];
}

const NUMBER_ONLY = new RegExp(
  `^(?:(?:class|${KIND})[ _#.-]*)?\\d{1,4}(?:[.-]\\d{1,4})*$`,
  "i",
);

/** A name for a class that has only a number and is about one thing. */
export const topicOfClass = (title: string, topics: readonly string[]) =>
  NUMBER_ONLY.test(title.trim()) && topics.length === 1 ? topics[0]! : null;
