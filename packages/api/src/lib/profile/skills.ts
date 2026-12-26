/** Fewer lines of one's own do not show that somebody can do it. */
const ENOUGH_LINES = 5;

const LANGUAGES: [RegExp, string][] = [
  [/\.html?$/i, "HTML"],
  [/\.(css|scss|sass|less)$/i, "CSS"],
  [/\.(js|jsx|mjs|cjs)$/i, "JavaScript"],
  [/\.(ts|tsx)$/i, "TypeScript"],
  [/\.py$/i, "Python"],
  [/\.java$/i, "Java"],
  [/\.c$/i, "C"],
  [/\.(cpp|cc|cxx)$/i, "C++"],
  [/\.sql$/i, "SQL"],
];

const LIBRARIES: Record<string, string> = {
  react: "React",
  "react-dom": "React",
  next: "Next.js",
  vue: "Vue",
  svelte: "Svelte",
  "@angular/core": "Angular",
  redux: "Redux",
  "react-redux": "Redux",
  "@reduxjs/toolkit": "Redux",
  "react-router": "React Router",
  "react-router-dom": "React Router",
  express: "Node.js",
  mongoose: "MongoDB",
  mongodb: "MongoDB",
  mysql: "MySQL",
  mysql2: "MySQL",
  pg: "PostgreSQL",
};

const COMMENT = /^(\/\/|\/\*|\*|#(?!include)|<!--)/;

const linesOf = (code: string) =>
  code
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 1 && !COMMENT.test(line));

/** The lines that were not in the file the student started from. */
function ownLines(code: string, starter: string) {
  const given = new Set(linesOf(starter));
  return linesOf(code).filter((line) => !given.has(line));
}

const inside = (html: string, tag: "style" | "script") =>
  [...html.matchAll(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}`, "gi"))]
    .map(([, code]) => code)
    .join("\n");

const packageOf = (path: string) =>
  path
    .split("/")
    .slice(0, path.startsWith("@") ? 2 : 1)
    .join("/");

function librariesIn(code: string) {
  const imports = code.matchAll(
    /(?:\bfrom|\bimport|\brequire\s*\()\s*["']([^"'./][^"']*)["']/g,
  );
  return [...imports].flatMap(([, path]) => LIBRARIES[packageOf(path!)] ?? []);
}

type Files = Record<string, string>;

/**
 * The languages and libraries a student has used in their own part of a piece
 * of work. What the starter files bring along does not count.
 */
export function skillsOf(files: Files, starter: Files = {}): string[] {
  const own = new Map<string, number>();
  const skills = new Set<string>();
  const count = (language: string, lines: number) =>
    own.set(language, (own.get(language) ?? 0) + lines);

  for (const [path, code] of Object.entries(files)) {
    const before = starter[path] ?? "";
    const [, language] = LANGUAGES.find(([ending]) => ending.test(path)) ?? [];
    if (!language) continue;
    const lines = ownLines(code, before);
    if (language === "HTML") {
      const style = ownLines(inside(code, "style"), before).length;
      const script = ownLines(inside(code, "script"), before).length;
      count("CSS", style);
      count("JavaScript", script);
      const markup = lines.filter(
        (line) => !/^<\/?(style|script)\b/i.test(line),
      );
      count("HTML", markup.length - style - script);
    } else count(language, lines.length);

    if (lines.length < ENOUGH_LINES) continue;
    for (const library of librariesIn(code)) skills.add(library);
    if (/\.[jt]sx$/i.test(path)) skills.add("React");
  }
  for (const [language, lines] of own)
    if (lines >= ENOUGH_LINES) skills.add(language);
  return [...skills].sort();
}
