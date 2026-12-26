/** Titles that templates begin with, which say nothing about the work. */
const FROM_TEMPLATES =
  /^(document|hello,?( world)?!?|react app|untitled|parcel sandbox|vite.*|.*starter|title)$/i;

const SIGNS: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  nbsp: " ",
  "#39": "'",
};
const LONGEST = 80;
/** Far enough for a heading, short enough for any file. */
const LOOK_AHEAD = 400;

/** The words of the first such element. */
function wordsOf(code: string, tag: "title" | "h1"): string {
  const start = code.search(new RegExp(`<${tag}[\\s>]`, "i"));
  if (start < 0) return "";
  const part = code.slice(start, start + LOOK_AHEAD);
  const end = part.search(new RegExp(`</${tag}`, "i"));
  if (end < 0) return "";
  return part
    .slice(0, end)
    .replace(/<[^>]*>|\{[^}]*\}/g, " ")
    .replace(/&(#?\w+);/g, (all, name: string) => SIGNS[name] ?? all)
    .replace(/\s+/g, " ")
    .trim();
}

/** What a page calls itself: its title, otherwise its first heading. */
export function titleOfCode(files: Record<string, string>): string | null {
  const paths = Object.keys(files).filter((path) =>
    /\.(html|[jt]sx?|vue|svelte)$/.test(path),
  );
  const pages = paths.filter((path) => path.endsWith("/index.html"));
  const names = [
    ...pages.map((path) => wordsOf(files[path]!, "title")),
    ...paths.map((path) => wordsOf(files[path]!, "h1")),
  ];
  const name = names.find((words) => words && !FROM_TEMPLATES.test(words));
  return name?.slice(0, LONGEST).trim() ?? null;
}
