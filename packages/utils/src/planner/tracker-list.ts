export interface ListItem {
  title: string;
  group: string | null;
  link: string | null;
}

const LINK = /https?:\/\/[^\s<>()[\]]+[^\s<>()[\].,;:!?]/i;
/** "[Two sum](https://...)" as notes and web pages write it. */
const NAMED_LINK = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/i;
const BULLET = /^\s*(?:[-*•▪◦]|\d{1,4}[.)]|[☐☑✓✔]|\[[ x]\])\s+/i;

const lastPart = (link: string): string => {
  try {
    const { hostname, pathname } = new URL(link);
    const part = pathname.split("/").filter(Boolean).pop();
    if (!part) return hostname;
    const words = decodeURIComponent(part)
      .replace(/\.\w{2,5}$/, "")
      .replace(/[-_]+/g, " ")
      .trim();
    return words.charAt(0).toUpperCase() + words.slice(1);
  } catch {
    return link;
  }
};

function readItem(line: string): Omit<ListItem, "group"> | null {
  const named = NAMED_LINK.exec(line);
  if (named) {
    const [, title = "", link = ""] = named;
    return { title: title.trim(), link };
  }
  const link = LINK.exec(line)?.[0] ?? null;
  // What stood around the link goes with it.
  const words = link
    ? line.replace(link, " ").replace(/\(\s*\)|[\s(:.,–-]+$/g, " ")
    : line;
  const title = words
    // Columns of a pasted table.
    .replace(/\s*[|\t]\s*/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^(?:[\s:–]|-\s)+|\s+$/g, "");
  if (/[\p{L}\p{N}]/u.test(title)) return { title, link };
  return link ? { title: lastPart(link), link } : null;
}

/**
 * A pasted list: one item per line, a line with # begins a group, and links
 * stay on their item. Bullets and numbers in front are left out.
 */
export function readList(text: string): ListItem[] {
  const items: ListItem[] = [];
  let group: string | null = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const heading = /^#+\s*(.*)$/.exec(line);
    if (heading) {
      group =
        heading[1]
          ?.replace(/\s*#+$/, "")
          .trim()
          .slice(0, 200) || null;
      continue;
    }
    const item = readItem(line.replace(BULLET, ""));
    if (item) items.push({ ...item, title: item.title.slice(0, 300), group });
  }
  return items;
}
