export interface Part {
  kind: "text" | "code" | "link" | "mention";
  text: string;
}

export type Block =
  | { kind: "code"; text: string }
  | { kind: "text"; parts: Part[] };

const FENCE = /```(?:[\w+#-]*\n)?([\s\S]+?)```/g;
const INLINE =
  /`([^`\n]+)`|(https?:\/\/[^\s<>"'`]*[^\s<>"'`.,;:!?)\]}])|(^|[^\w@./])@(\w+)/g;

function readLine(text: string): Part[] {
  const parts: Part[] = [];
  let end = 0;
  const addText = (until: number) => {
    if (until > end) parts.push({ kind: "text", text: text.slice(end, until) });
  };
  for (const match of text.matchAll(INLINE)) {
    const [all, code, link, before = "", mention] = match;
    // Older phones cannot look behind, so the sign before a name is matched.
    addText(match.index + before.length);
    if (code !== undefined) parts.push({ kind: "code", text: code });
    else if (link !== undefined) parts.push({ kind: "link", text: link });
    else if (mention !== undefined) {
      parts.push({ kind: "mention", text: mention });
    }
    end = match.index + all.length;
  }
  addText(text.length);
  return parts;
}

/** What somebody wrote: text with links and names, and code between ```. */
export function readMessage(content: string): Block[] {
  const blocks: Block[] = [];
  let end = 0;
  const addText = (until: number) => {
    const text = content.slice(end, until).trim();
    if (text) blocks.push({ kind: "text", parts: readLine(text) });
  };
  for (const match of content.matchAll(FENCE)) {
    addText(match.index);
    const code = (match[1] ?? "").replace(/^\n+|\s+$/g, "");
    if (code) blocks.push({ kind: "code", text: code });
    end = match.index + match[0].length;
  }
  addText(content.length);
  return blocks;
}

/** One line for a list, without the signs around code. */
export const plainText = (content: string) =>
  content
    .replace(/```(?:[\w+#-]*\n)?/g, " ")
    .replace(/`/g, "")
    .replace(/\s+/g, " ")
    .trim();
