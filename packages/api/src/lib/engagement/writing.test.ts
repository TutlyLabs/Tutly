import { describe, expect, it, vi } from "vitest";

import { insertedCharacters, ownCharacters, textOf } from "./writing";

vi.mock("@tutly/db", () => ({ db: {} }));

const TASK =
  "Build a responsive navigation bar with three links and a menu button that opens on small screens.";
const OWN =
  "Flexbox puts the links in a row. I used a media query to hide them and show the button instead.";

/** Saves after every few words, as the editor does. */
function saveInPieces(text: string, sources: string[], wordsPerSave = 3) {
  const words = text.split(" ");
  let before = "";
  let total = 0;
  for (let at = wordsPerSave; at < words.length + wordsPerSave; ) {
    const after = words.slice(0, at).join(" ");
    total += ownCharacters({
      before,
      after,
      sources,
      secondsSinceLastSave: before ? 8 : null,
    });
    before = after;
    at += wordsPerSave;
  }
  return total;
}

describe("own writing", () => {
  it("counts what was typed, however often it is saved", () => {
    const length = OWN.replace(/\s+/g, "").length;
    for (const wordsPerSave of [1, 3, 7]) {
      const counted = saveInPieces(OWN, [TASK], wordsPerSave);
      expect(counted).toBeGreaterThan(length * 0.75);
      expect(counted).toBeLessThanOrEqual(length);
    }
  });

  it("does not count a copied task, not even in small pieces", () => {
    for (const wordsPerSave of [1, 2, 3, 7])
      expect(saveInPieces(TASK, [TASK], wordsPerSave)).toBeLessThan(15);
  });

  it("does not count the same text twice in one note", () => {
    const twice = { before: OWN, after: `${OWN} ${OWN}`, sources: [] };
    // Only the seam between the two copies is new.
    expect(ownCharacters({ ...twice, secondsSinceLastSave: 60 })).toBeLessThan(
      15,
    );
  });

  it("does not count a big or a sudden insert", () => {
    const long = Array.from({ length: 120 }, (_, i) => `word${i}`).join(" ");
    const save = { before: "", sources: [], secondsSinceLastSave: null };
    expect(ownCharacters({ ...save, after: long })).toBe(0);
    expect(ownCharacters({ ...save, after: OWN })).toBeGreaterThan(50);
    expect(
      ownCharacters({ ...save, after: OWN, secondsSinceLastSave: 2 }),
    ).toBe(0);
  });

  it("does not count deleting, spacing or saving again", () => {
    const save = { sources: [], secondsSinceLastSave: 30 };
    expect(ownCharacters({ ...save, before: OWN, after: OWN })).toBe(0);
    expect(ownCharacters({ ...save, before: OWN, after: "Flexbox" })).toBe(0);
    expect(ownCharacters({ ...save, before: OWN, after: `${OWN}  \n` })).toBe(
      0,
    );
  });

  it("reads other scripts", () => {
    const after = "यह कक्षा बहुत अच्छी थी और मैंने बहुत कुछ सीखा";
    const save = { before: "", sources: [], secondsSinceLastSave: null };
    expect(ownCharacters({ ...save, after })).toBeGreaterThan(20);
  });

  it("finds the text of any editor document", () => {
    const paragraph = (text: string) => ({
      type: "paragraph",
      children: [{ text, bold: true }],
    });
    const document = { root: [paragraph("One"), paragraph("two")] };
    expect(textOf(document)).toBe("One\ntwo");
    expect(textOf(null)).toBe("");
    expect(textOf("plain")).toBe("");
  });

  it("measures every changed line of code, but not its spacing", () => {
    const before = "let a = 1;\nlet b = 2;\nlet c = 3;\nshow(a);";
    const after = "let a = 12;\n  let b = 2;\nlet c = 34;\n\nshow(a);";
    expect(insertedCharacters(before, after)).toBe(2);
    expect(insertedCharacters(before, `${before}\nshow(b);`)).toBe(8);
    expect(insertedCharacters(before, "show(a);\nlet a = 1;")).toBe(0);
  });

  it("measures only the part that differs", () => {
    expect(insertedCharacters("one three", "one two three")).toBe(3);
    expect(insertedCharacters("aaa", "aaaa")).toBe(1);
    expect(insertedCharacters("one two", "one")).toBe(0);
  });
});
