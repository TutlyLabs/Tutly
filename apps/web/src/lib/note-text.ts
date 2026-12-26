import { formatDurationSeconds } from "@tutly/utils";

import { type NoteNode as Node, savedFile } from "./note-files";

const INSIDE_A_LINE = new Set(["text", "videoTime", "hardBreak"]);

function read(node: Node): string {
  // A file stands below the words, with its own sign.
  if (savedFile(node)) return "";
  const { type, text, attrs, content = [] } = node;
  if (type === "videoTime" && typeof attrs?.second === "number")
    return formatDurationSeconds(attrs.second);
  if (type === "hardBreak") return " ";
  const isLine = content.every(({ type: of = "" }) => INSIDE_A_LINE.has(of));
  return (text ?? "") + content.map(read).join(isLine ? "" : " ");
}

/** The words of a note on one line, without any formatting. */
export function noteText({
  description,
  descriptionJson,
}: {
  description: string | null;
  descriptionJson: unknown;
}) {
  const text =
    descriptionJson && typeof descriptionJson === "object"
      ? read(descriptionJson as Node)
      : (description ?? "").replace(/<[^>]+>|[#*_`>]+/g, " ");
  return text.replace(/\s+/g, " ").trim();
}

/** The addresses of the pictures in a note, in order. */
export function notePictures(document: unknown): string[] {
  if (!document || typeof document !== "object") return [];
  const { type, attrs, content = [] } = document as Node;
  if (type === "image" && typeof attrs?.src === "string") return [attrs.src];
  return content.flatMap(notePictures);
}

/** Before the hit, so that one sees what it is about. */
const LEAD = 40;

/** Begins shortly before what was searched for, when that stands far behind. */
export function excerpt(text: string, asked: string) {
  const at = asked ? text.toLowerCase().indexOf(asked.toLowerCase()) : -1;
  if (at < 2 * LEAD) return text;
  const from = text.lastIndexOf(" ", at - LEAD);
  return `… ${text.slice(from === -1 ? at - LEAD : from + 1)}`;
}
