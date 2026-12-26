import type { CompilerNote, Language, RunLimits } from "@tutly/utils/code-run";
import { LANGUAGES } from "@tutly/utils/code-run";

export interface Toolchain {
  /** Several languages can share an image. */
  image: "c" | "python" | "java" | "node" | "go";
  version: string[];
  /** Builds or only checks. Its errors mean that nothing runs. */
  build?: (_files: string[], _code: string) => string[];
  run: (_limits: RunLimits) => string[];
  /** What the language itself needs on top of the program. */
  ownMemoryMb: number;
  /** Says so itself when its memory is full. */
  outOfMemory?: RegExp;
  /** The line in an error that belongs to the student. */
  place?: RegExp;
}

const files = (all: string[], ending: string) =>
  all.filter((name) => name.endsWith(ending));

/**
 * Reading these takes longer than the program itself. Only what a program
 * includes anyway, or its own names could clash with what it never asked for.
 */
const preparedHeader = (code: string) =>
  /#\s*include\s*<bits\/stdc\+\+\.h>/.test(code)
    ? ["-include", "/opt/headers/all.h"]
    : /#\s*include\s*<iostream>/.test(code)
      ? ["-include", "/opt/headers/iostream.h"]
      : [];

export const TOOLCHAINS: Record<Language, Toolchain> = {
  c: {
    image: "c",
    version: ["gcc", "-dumpfullversion"],
    build: () => [
      ...["gcc", "-O2", "-std=gnu17", "-Wall", "-Wno-unused-result"],
      ...["-o", "program", LANGUAGES.c.mainFile, "-lm"],
    ],
    run: () => ["/work/program"],
    ownMemoryMb: 8,
  },
  cpp: {
    image: "c",
    version: ["g++", "-dumpfullversion"],
    build: (_files, code) => [
      ...["g++", "-O2", "-std=gnu++17", "-Wall", "-Wno-unused-result"],
      ...preparedHeader(code),
      ...["-o", "program", LANGUAGES.cpp.mainFile],
    ],
    run: () => ["/work/program"],
    ownMemoryMb: 8,
    outOfMemory: /std::bad_alloc/,
  },
  python: {
    image: "python",
    version: [
      "python3",
      "-c",
      "import platform; print(platform.python_version())",
    ],
    build: (all) => ["python3", "-I", "/opt/check.py", ...files(all, ".py")],
    run: () => ["python3", `/work/${LANGUAGES.python.mainFile}`],
    ownMemoryMb: 16,
    outOfMemory: /^MemoryError/m,
    place: /File "\/work\/([^"/]+\.py)", line (\d+)/g,
  },
  java: {
    image: "java",
    version: ["java", "-version"],
    build: (all) => [
      ...["javac", "-J-XX:+UseSerialGC", "-J-XX:TieredStopAtLevel=1"],
      ...["-J-XX:AOTCache=/opt/javac.aot", "-J-Xmx256m", "-proc:none"],
      ...["-encoding", "UTF-8", "-Xlint:none"],
      ...["-d", "/work", ...files(all, ".java")],
    ],
    run: ({ memoryMb }) => [
      ...["java", "-XX:+UseSerialGC", "-XX:TieredStopAtLevel=1"],
      ...["-XX:-UsePerfData", "-Xshare:auto", "-Xss32m", `-Xmx${memoryMb}m`],
      ...["-cp", "/work", "Main"],
    ],
    ownMemoryMb: 128,
    outOfMemory: /java\.lang\.OutOfMemoryError/,
    place: /\(((?:Main|Solution)\.java):(\d+)\)/g,
  },
  javascript: {
    image: "node",
    version: ["node", "-p", "process.versions.node"],
    build: (all) => ["node", "/opt/check.mjs", ...files(all, ".js")],
    run: ({ memoryMb }) => [
      "node",
      `--max-old-space-size=${memoryMb}`,
      "--stack-size=4000",
      `/work/${LANGUAGES.javascript.mainFile}`,
    ],
    ownMemoryMb: 96,
    outOfMemory: /JavaScript heap out of memory/,
    place: /\/work\/([^/:)\s]+\.js):(\d+)/g,
  },
  go: {
    image: "go",
    version: ["go", "env", "GOVERSION"],
    build: (all) => ["go", "build", "-o", "program", ...files(all, ".go")],
    run: () => ["/work/program"],
    ownMemoryMb: 32,
    place: /\/work\/([^/:\s]+\.go):(\d+)/g,
  },
  sql: {
    image: "node",
    version: [
      "node",
      "--no-warnings",
      "-p",
      'new (require("node:sqlite").DatabaseSync)(":memory:").prepare("select sqlite_version() v").get().v',
    ],
    run: () => ["node", "--no-warnings", "/opt/query.mjs"],
    ownMemoryMb: 96,
  },
};

/** `file:line:column: error: message`, which every compiler here can say. */
const NOTE =
  /^(?:\.\/|\/work\/)?([\w.-]+):(\d+):(?:(\d+):)?\s*(?:(fatal error|error|warning|note)s?:\s*)?(.+)$/gm;

export function notesIn(output: string): CompilerNote[] {
  return [...output.matchAll(NOTE)].flatMap(
    ([, file, line, column, kind, message]) =>
      kind === "note"
        ? []
        : [
            {
              file: file!,
              line: Number(line),
              ...(column && { column: Number(column) }),
              message: message!.trim(),
              isError: kind !== "warning",
            },
          ],
  );
}

/** Where in the student's file it went wrong: the last call that is theirs. */
export function placeIn(
  { place }: Toolchain,
  language: Language,
  stderr: string,
): { file: string; line: number } | undefined {
  if (!place) return undefined;
  const all = [...stderr.matchAll(place)].map(([, file, line]) => ({
    file: file!,
    line: Number(line),
  }));
  const { functionFile } = LANGUAGES[language];
  const theirs = all.filter(({ file }) => file === functionFile);
  const calls = theirs.length > 0 ? theirs : all;
  // Python names the innermost call last, the others name it first.
  return language === "python" ? calls.at(-1) : calls[0];
}
