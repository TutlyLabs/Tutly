const codeOf = (file: unknown) =>
  typeof file === "string"
    ? file
    : ((file as { code?: unknown } | null)?.code ?? null);

/**
 * A page in a closed frame has no storage and stops at the first use of it.
 * This one forgets everything with the frame.
 */
export const STORAGE = `<script>try{localStorage}catch{for(const name of["localStorage","sessionStorage"]){const kept=new Map();Object.defineProperty(window,name,{value:{getItem:k=>kept.get(String(k))??null,setItem:(k,v)=>void kept.set(String(k),String(v)),removeItem:k=>void kept.delete(String(k)),clear:()=>kept.clear(),key:i=>[...kept.keys()][i]??null,get length(){return kept.size}}})}}</script>`;

/** Before every other script, and after the doctype, which must come first. */
function withStorage(page: string) {
  const place = [/<head\b[^>]*>/i, /<html\b[^>]*>/i, /^\s*<!doctype[^>]*>/i]
    .map((pattern) => pattern.exec(page))
    .find((match) => match !== null);
  const at = place ? place.index + place[0].length : 0;
  return page.slice(0, at) + STORAGE + page.slice(at);
}

/**
 * One document from the files of a plain web page, so that it runs in a frame
 * of its own, without a server and away from the account of whoever looks.
 */
export function webPageOf(stored: unknown): string | null {
  if (typeof stored !== "object" || stored === null) return null;
  const files = new Map(
    Object.entries(stored).flatMap(([path, file]): [string, string][] => {
      const code = codeOf(file);
      return typeof code === "string"
        ? [[path.replace(/^\.?\/+/, "").toLowerCase(), code]]
        : [];
    }),
  );
  const start =
    files.get("index.html") ??
    [...files].find(([path]) => path.endsWith(".html"))?.[1];
  if (!start) return null;
  const find = (link: string) =>
    files.get(
      link
        .split(/[?#]/)[0]!
        .replace(/^\.?\/+/, "")
        .toLowerCase(),
    );
  const page = start
    .replace(
      /<link\b[^>]*\bhref\s*=\s*["']([^"']+)["'][^>]*>/gi,
      (tag, link: string) => {
        const style = /stylesheet/i.test(tag) ? find(link) : undefined;
        return style === undefined
          ? tag
          : `<style>${style.replaceAll("</style", "<\\/style")}</style>`;
      },
    )
    .replace(
      /<script\b([^>]*)\bsrc\s*=\s*["']([^"']+)["']([^>]*)>\s*<\/script>/gi,
      (tag, before: string, link: string, after: string) => {
        const script = find(link);
        if (script === undefined) return tag;
        const code = script.replaceAll("</script", "<\\/script");
        // Only a module waits for the page when its code stands inside it.
        const waits = /\bdefer\b/i.test(before + after);
        const isModule = /type\s*=\s*["']module["']/i.test(before + after);
        return `<script${isModule || waits ? ' type="module"' : ""}>${code}</script>`;
      },
    );
  return withStorage(page);
}
