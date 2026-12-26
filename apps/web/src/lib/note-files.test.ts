import { describe, expect, it } from "vitest";

import {
  fromPeaks,
  fromSaved,
  noteFiles,
  type NoteFile,
  pdfPages,
  PEAKS,
  toPeaks,
  toSaved,
  withArrived,
  withAtEnd,
} from "./note-files";

const sheet: NoteFile = {
  fileId: "f1",
  name: "worksheet-9.pdf",
  kind: "FILE",
  size: 1200,
  pages: 2,
};
const line = (words: string) => ({
  type: "paragraph",
  content: [{ type: "text", text: words }],
});
const block = { type: "noteFile", attrs: { file: sheet } };
const item = { type: "listItem", content: [line("In a list"), block] };
const open = {
  type: "doc",
  content: [line("Above"), { type: "bulletList", content: [item] }],
};

describe("a file in a note", () => {
  it("is saved as a line that an older app can read, and comes back", () => {
    const saved = toSaved(open);
    expect(JSON.stringify(saved)).not.toContain('"type":"noteFile"');
    expect(JSON.stringify(saved)).toContain('"text":"worksheet-9.pdf"');
    expect(noteFiles(saved)).toEqual([sheet]);
    expect(fromSaved(saved)).toEqual(open);
  });

  it("is not saved before it has arrived", () => {
    const waiting = { type: "noteFile", attrs: { file: null, upload: "u1" } };
    const text = { type: "doc", content: [line("Above"), waiting] };
    expect(toSaved(text)).toEqual({ type: "doc", content: [line("Above")] });
    expect(withArrived(text, "u1", block)).toEqual({
      type: "doc",
      content: [line("Above"), block],
    });
    expect(withArrived(text, "u2", block)).toEqual(text);
  });

  it("can be the first thing in a note", () => {
    expect(withAtEnd("", block)).toEqual({ type: "doc", content: [block] });
    expect(withAtEnd(open, block).content).toHaveLength(3);
    expect(withAtEnd("old text", block).content).toEqual([
      line("old text"),
      block,
    ]);
    expect(noteFiles(null)).toEqual([]);
    expect(toSaved("old text")).toBe("old text");
  });
});

describe("what a file says about itself", () => {
  it("knows the pages of a PDF, if they can be read", () => {
    expect(pdfPages("<</Linearized 1/L 900/N 12/T 80>>")).toBe(12);
    expect(
      pdfPages("<</Type/Pages/Kids[1 0 R]/Count 2>> <</Count 7 /Type /Pages>>"),
    ).toBe(7);
    expect(pdfPages("<</Type/Page/Parent 1 0 R>>")).toBeUndefined();
  });

  it("keeps the shape of a voice in a few letters", () => {
    const letters = toPeaks([0, 0.2, 0.4, 0.1]);
    expect(letters).toHaveLength(PEAKS);
    expect(letters).toMatch(/^a+[a-j]+$/);
    expect(Math.max(...fromPeaks(letters))).toBe(1);
    expect(fromPeaks(letters)[0]).toBe(0);
    expect(toPeaks([])).toBe("");
  });
});
