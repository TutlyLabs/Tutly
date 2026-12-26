import { withStandins } from "@/app/(protected)/playgrounds/_components/ide/staticPreview";
import { isTestPath } from "@tutly/api/lib/template-policy";

const EMPTY = "<!DOCTYPE html><html><head></head><body></body></html>";

/**
 * Root-relative styles and scripts have no address inside a frame of their own;
 * their code is put into the page instead. Repeats until nothing changes, so
 * that a nested match cannot survive.
 */
function withoutLocalFiles(html: string): string {
  const local =
    /<link\b[^>]*\bhref\s*=\s*["']\/[^"']*["'][^>]*>|<script\b[^>]*\bsrc\s*=\s*["']\/[^"']*["'][^>]*>\s*<\/script>/gi;
  let before: string;
  do {
    before = html;
    html = html.replace(local, "");
  } while (html !== before);
  return html;
}

/** One page out of the HTML, CSS and JavaScript files of a project. */
export function buildStaticPage(
  files: Record<string, string>,
  /** Runs before the scripts of the project. */
  firstScript = "",
): string {
  const parts = Object.entries(files).filter(
    ([path]) =>
      path !== "/index.html" && path !== "/package.json" && !isTestPath(path),
  );
  const styles = parts
    .filter(([path]) => path.endsWith(".css"))
    .map(([path, code]) => `<style data-src="${path}">\n${code}\n</style>`);
  const scripts = parts
    .filter(([path]) => path.endsWith(".js"))
    .map(([path, code]) => `<script data-src="${path}">\n${code}\n</script>`);

  const html = insertBefore(
    /<\/body\s*>/i,
    `${firstScript}\n${scripts.join("\n")}\n`,
    withoutLocalFiles(files["/index.html"] ?? EMPTY),
    "END",
  );
  return withStandins(
    insertBefore(/<\/head\s*>/i, `${styles.join("\n")}\n`, html, "START"),
  );
}

/** Many pages leave out a closing tag; their styles and scripts still count. */
function insertBefore(
  tag: RegExp,
  text: string,
  html: string,
  otherwise: "START" | "END",
): string {
  // A function, because `$&` in the code of a student is not a pattern.
  if (tag.test(html)) return html.replace(tag, (match) => `${text}${match}`);
  return otherwise === "END"
    ? html + text
    : html.replace(
        /^\s*(?:<!doctype[^>]*>)?/i,
        (doctype) => `${doctype}${text}`,
      );
}
