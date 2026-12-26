import { isLanguage, LANGUAGES } from "@tutly/utils/code-run";

export interface CodeFile {
  path: string;
  /** The last part of the path. */
  name: string;
  code: string;
}

const MOST_FILES = 8;
const NOT_WRITTEN =
  /(^|\/)(node_modules|dist|build|public|__tests__|__hidden__)\/|(^|\/)\.|\.(test|spec)\.|\.d\.ts$|(^|\/)(package(-lock)?|tsconfig[^/]*|jsconfig|sandbox\.config)\.json$|\.(lock|svg|png|jpe?g|ico|webp|md)$|(^|\/)[^/]+\.config\.[cm]?[jt]s$|(^|\/)(setupTests|reportWebVitals|vite-env)\./i;
const FIRST = [/(^|\/)app\.[jt]sx?$/i, /(^|\/)(script|index|main)\.[jt]sx?$/i];

const rankOf = (path: string) => {
  const place = FIRST.findIndex((pattern) => pattern.test(path));
  if (place >= 0) return place;
  if (/\.[cm]?[jt]sx?$/i.test(path)) return FIRST.length;
  return /\.html?$/i.test(path) ? FIRST.length + 1 : FIRST.length + 2;
};

/** The files a student wrote in, without tests and settings of the project. */
export function filesOf(stored: unknown): CodeFile[] {
  if (typeof stored !== "object" || stored === null) return [];
  return Object.entries(stored)
    .flatMap(([path, file]: [string, unknown]) => {
      const code =
        typeof file === "string"
          ? file
          : (file as { code?: unknown } | null)?.code;
      const isHidden = (file as { hidden?: unknown } | null)?.hidden === true;
      if (typeof code !== "string" || !code.trim() || isHidden) return [];
      if (NOT_WRITTEN.test(path)) return [];
      return [{ path, name: path.slice(path.lastIndexOf("/") + 1), code }];
    })
    .sort(
      (a, b) => rankOf(a.path) - rankOf(b.path) || a.path.localeCompare(b.path),
    )
    .slice(0, MOST_FILES);
}

/** What was handed in for a coding exercise: one file in one language. */
export function exerciseFile(stored: unknown): CodeFile[] {
  const { language, code } = (stored ?? {}) as Record<string, unknown>;
  if (!isLanguage(language) || typeof code !== "string") return [];
  const path = LANGUAGES[language].mainFile;
  return [{ path, name: path, code }];
}

export type Token = "word" | "text" | "call" | "note" | null;

const WORDS =
  "async await break case catch class const continue default delete do else export extends false finally for from function if import in instanceof interface let new null of return static super switch this throw true try type typeof undefined var void while yield";
const SCRIPT = new RegExp(
  [
    "(?<note>//[^\\n]*|/\\*[\\s\\S]*?\\*/)",
    "(?<text>\"(?:\\\\.|[^\"\\\\\\n])*\"|'(?:\\\\.|[^'\\\\\\n])*'|`(?:\\\\.|[^`\\\\])*`)",
    `(?<word>\\b(?:${WORDS.replaceAll(" ", "|")})\\b)`,
    "(?<call>\\b[A-Za-z_$][\\w$]*(?=\\s*\\()|(?<=</?)[A-Za-z][\\w.-]*)",
  ].join("|"),
  "g",
);
const MARKUP = new RegExp(
  [
    "(?<note><!--[\\s\\S]*?-->)",
    '(?<text>"[^"\\n]*")',
    "(?<call>(?<=</?)[A-Za-z][\\w-]*)",
  ].join("|"),
  "g",
);
const STYLE = new RegExp(
  [
    "(?<note>/\\*[\\s\\S]*?\\*/)",
    "(?<text>\"[^\"\\n]*\"|'[^'\\n]*'|#[0-9a-fA-F]{3,8}\\b)",
    "(?<word>@[\\w-]+)",
    "(?<call>[\\w-]+(?=\\s*:\\s*[^{}]*[;}\\n]))",
  ].join("|"),
  "g",
);

/** Enough colour to read code by, without loading an editor. */
export function tokensOf({ name, code }: CodeFile): [Token, string][] {
  const pattern = /\.html?$/i.test(name)
    ? MARKUP
    : /\.(css|scss)$/i.test(name)
      ? STYLE
      : SCRIPT;
  const tokens: [Token, string][] = [];
  let end = 0;
  for (const match of code.matchAll(pattern)) {
    if (match.index > end) tokens.push([null, code.slice(end, match.index)]);
    const [kind] = Object.entries(match.groups!).find(([, text]) => text)!;
    tokens.push([kind as Token, match[0]]);
    end = match.index + match[0].length;
  }
  if (end < code.length) tokens.push([null, code.slice(end)]);
  return tokens;
}
