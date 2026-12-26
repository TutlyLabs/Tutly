/** A file or a voice note in a note. Pictures are plain images. */
export interface NoteFile {
  fileId: string;
  name: string;
  kind: "FILE" | "VOICE";
  size: number;
  /** Of a PDF, when it says so. */
  pages?: number;
  /** Of something one can hear. */
  seconds?: number;
  /** How loud it is over its length, one letter each, "a" is silence. */
  peaks?: string;
}

/** Whatever the editor has: a document or a part of it. */
export interface NoteNode {
  type?: string;
  text?: string;
  attrs?: Record<string, unknown>;
  content?: NoteNode[];
}

const isNode = (value: unknown): value is NoteNode =>
  typeof value === "object" && value !== null;

export function readNoteFile(value: unknown): NoteFile | null {
  if (!isNode(value)) return null;
  const file = value as Partial<NoteFile>;
  return typeof file.fileId === "string" && typeof file.name === "string"
    ? (file as NoteFile)
    : null;
}

/** The file that a saved line stands for. */
export const savedFile = ({ attrs }: NoteNode) => readNoteFile(attrs?.noteFile);

const map = (
  node: NoteNode,
  change: (node: NoteNode) => NoteNode | null,
): NoteNode | null => {
  const changed = change(node);
  if (changed !== node || !node.content) return changed;
  const content = node.content.flatMap((child) => map(child, change) ?? []);
  return { ...node, content };
};

/**
 * Saved as a line with the name of the file. An older app does not know the
 * block, and an editor that meets an unknown block empties the whole note.
 */
export function toSaved(document: unknown): unknown {
  if (!isNode(document)) return document;
  return map(document, (node) => {
    if (node.type !== "noteFile") return node;
    const file = readNoteFile(node.attrs?.file);
    // Still on its way. It is added when it has arrived.
    if (!file) return null;
    return {
      type: "paragraph",
      attrs: { noteFile: file },
      content: [{ type: "text", text: file.name }],
    };
  });
}

export function fromSaved<T>(document: T): T {
  if (!isNode(document)) return document;
  return map(document, (node) => {
    const file = savedFile(node);
    return file ? { type: "noteFile", attrs: { file } } : node;
  }) as T;
}

/** The files in a saved note, in order. */
export function noteFiles(document: unknown): NoteFile[] {
  if (!isNode(document)) return [];
  const file = savedFile(document);
  return file ? [file] : (document.content ?? []).flatMap(noteFiles);
}

/** Puts what arrived where its place was kept. */
export function withArrived(
  document: unknown,
  uploadId: string,
  arrived: NoteNode,
): unknown {
  if (!isNode(document)) return document;
  return map(document, (node) =>
    node.attrs?.upload === uploadId ? arrived : node,
  );
}

export function withAtEnd(document: unknown, node: NoteNode): NoteNode {
  // A note from before the editor is plain text.
  const old =
    typeof document === "string" && document.trim() !== ""
      ? [{ type: "paragraph", content: [{ type: "text", text: document }] }]
      : [];
  const content = isNode(document) ? (document.content ?? []) : old;
  return { type: "doc", content: [...content, node] };
}

/** How many pages a PDF says it has. Some hide it, then nothing. */
export function pdfPages(bytes: string): number | undefined {
  const linear = /\/Linearized\b[^>]*?\/N\s+(\d+)/.exec(bytes)?.[1];
  const counts = [
    ...bytes.matchAll(/\/Type\s*\/Pages\b[^>]*?\/Count\s+(\d+)/g),
    ...bytes.matchAll(/\/Count\s+(\d+)[^>]*?\/Type\s*\/Pages\b/g),
  ].map((match) => Number(match[1]));
  return Number(linear) || Math.max(0, ...counts) || undefined;
}

const LETTERS = 9;
export const PEAKS = 28;

/** Squeezes the loudness of a recording into a few letters. */
export function toPeaks(levels: readonly number[]): string {
  if (levels.length === 0) return "";
  const loudest = Math.max(...levels, 0.01);
  return Array.from({ length: PEAKS }, (_, index) => {
    const from = Math.floor((index * levels.length) / PEAKS);
    const to = Math.ceil(((index + 1) * levels.length) / PEAKS);
    const share = Math.max(...levels.slice(from, to)) / loudest;
    return String.fromCharCode(97 + Math.round(share * LETTERS));
  }).join("");
}

/** From 0 to 1. */
export const fromPeaks = (peaks: string) =>
  [...peaks].map((letter) =>
    Math.min(1, Math.max(0, (letter.charCodeAt(0) - 97) / LETTERS)),
  );
