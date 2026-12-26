import "server-only";

import type { Font } from "harfbuzzjs";
import { readFile } from "node:fs/promises";
import path from "node:path";

/** Each script with the characters that its font in `public/fonts` has. */
const SCRIPTS = {
  devanagari: "\u0900-\u097f",
  bengali: "\u0980-\u09ff\u0964\u0965",
  gurmukhi: "\u0a00-\u0a7f\u0964\u0965",
  gujarati: "\u0a80-\u0aff\u0964\u0965",
  oriya: "\u0b00-\u0b7f\u0964\u0965",
  tamil: "\u0b80-\u0bff",
  telugu: "\u0c00-\u0c7f",
  kannada: "\u0c80-\u0cff",
  malayalam: "\u0d00-\u0d7f",
} as const;
type Script = keyof typeof SCRIPTS;
const NAMES = Object.keys(SCRIPTS) as Script[];

/** Latin, which our usual font draws, and the signs between words. */
const SHARED =
  "\u0020-\u007e\u00c0-\u00ff\u200c\u200d\u2013\u2014\u2018\u2019\u201c\u201d\u2026\u20b9";

const count = (text: string, signs: RegExp) => text.match(signs)?.length ?? 0;
const letters = (text: string) => count(text, /[\p{L}\p{M}]/gu);

/** The main script of a text, and the text without signs the font lacks. */
export function inOneScript(
  text: string,
): { script: Script; text: string } | null {
  const flat = text.normalize("NFC").replace(/\s+/g, " ").trim();
  const [first] = NAMES.map((script) => ({
    script,
    amount: count(flat, new RegExp(`[${SCRIPTS[script]}]`, "gu")),
  })).sort((a, b) => b.amount - a.amount);
  if (!first?.amount) return null;
  const { script } = first;
  const left = flat
    .replace(new RegExp(`[^${SCRIPTS[script]}${SHARED}]`, "gu"), "")
    .replace(/ +/g, " ")
    .trim();
  return letters(left) >= letters(flat) * 0.8 ? { script, text: left } : null;
}

const read = (file: string) =>
  readFile(path.join(process.cwd(), "public", "fonts", `${file}.ttf`));

const load = async (file: string) => {
  const [hb, bytes] = await Promise.all([import("harfbuzzjs"), read(file)]);
  return { hb, face: new hb.Face(new hb.Blob(bytes)) };
};
const loaded = new Map<string, ReturnType<typeof load>>();

function faceOf(file: string) {
  const known = loaded.get(file);
  if (known) return known;
  const face = load(file);
  loaded.set(file, face);
  face.catch(() => loaded.delete(file));
  return face;
}

/** Everything is counted in the size of the font, whatever its own units. */
interface Glyph {
  id: number;
  font: Font;
  unit: number;
  x: number;
  y: number;
  end: number;
}

/** A shaper only knows one script at a time. */
function runsOf(script: Script, text: string) {
  const isOwn = new RegExp(`[${SCRIPTS[script]}\u200c\u200d\u20b9]`, "u");
  const runs: { text: string; isLatin: boolean | null }[] = [];
  for (const sign of text) {
    const isLatin = isOwn.test(sign)
      ? false
      : /[\p{Script=Latin}\d]/u.test(sign)
        ? true
        : null;
    const last = runs.at(-1);
    if (last && (isLatin === null || (last.isLatin ?? isLatin) === isLatin)) {
      last.text += sign;
      last.isLatin ??= isLatin;
    } else runs.push({ text: sign, isLatin });
  }
  return runs;
}

/** Letters join and change places here, which a font alone does not do. */
async function shaperFor(script: Script, weight: 500 | 700) {
  const [own, latin] = await Promise.all([
    faceOf(script),
    faceOf(`onest-${weight}`),
  ]);
  const { hb } = own;
  const ownFont = new hb.Font(own.face);
  ownFont.setVariations([new hb.Variation("wght", weight)]);
  const latinFont = new hb.Font(latin.face);

  return (text: string): Glyph[] => {
    let x = 0;
    return runsOf(script, text).flatMap((run) => {
      const [font, unit] = run.isLatin
        ? [latinFont, 1 / latin.face.upem]
        : [ownFont, 1 / own.face.upem];
      const buffer = new hb.Buffer();
      buffer.addText(run.text);
      buffer.guessSegmentProperties();
      hb.shape(font, buffer);
      return buffer
        .getGlyphInfosAndPositions()
        .map(({ codepoint, xAdvance = 0, xOffset = 0, yOffset = 0 }) => {
          const at = { x: x + xOffset * unit, y: yOffset * unit };
          x += xAdvance * unit;
          return { id: codepoint, font, unit, ...at, end: x };
        });
    });
  };
}

/** The glyphs of a text in their order, for tests. */
export async function glyphsOf(text: string): Promise<number[]> {
  const found = inOneScript(text);
  if (!found) return [];
  const shape = await shaperFor(found.script, 700);
  return shape(found.text).map(({ id }) => id);
}

const widthOf = (glyphs: Glyph[]) => glyphs.at(-1)?.end ?? 0;

/** Words into lines. What is too much for the last one ends in "…". */
function toLines(
  text: string,
  shape: (text: string) => Glyph[],
  width: number,
  most: number,
) {
  const words = text.split(" ");
  const lines: string[] = [];
  let line = words.shift() ?? "";
  for (const word of words) {
    if (widthOf(shape(`${line} ${word}`)) <= width) {
      line += ` ${word}`;
      continue;
    }
    if (lines.length === most - 1) {
      while (line.includes(" ") && widthOf(shape(`${line}…`)) > width)
        line = line.slice(0, line.lastIndexOf(" "));
      return { lines: [...lines, `${line}…`], isWhole: false };
    }
    lines.push(line);
    line = word;
  }
  return { lines: [...lines, line], isWhole: true };
}

/** The space of a line: never less than usual, more for tall letters. */
function spaceOf(glyphs: Glyph[]) {
  let [left, right, top, bottom] = [0, 0, 0.78, -0.24];
  for (const { id, font, unit, x, y } of glyphs) {
    const ink = font.glyphExtents(id);
    if (!ink) continue;
    left = Math.min(left, x + ink.xBearing * unit);
    right = Math.max(right, x + (ink.xBearing + ink.width) * unit);
    top = Math.max(top, y + ink.yBearing * unit);
    bottom = Math.min(bottom, y + (ink.yBearing + ink.height) * unit);
  }
  return { left, right, top, bottom };
}

export interface Outline {
  src: string;
  width: number;
  height: number;
}

/**
 * Text in an Indian script as a picture made of outlines, drawn here with our
 * own fonts. `null` when it is in none of these scripts.
 */
export async function outline(
  text: string | null | undefined,
  {
    sizes,
    weight,
    color,
    width,
    lines: most,
  }: {
    /** From large to small; the first one that holds the whole text. */
    sizes: readonly number[];
    weight: 500 | 700;
    color: string;
    width: number;
    lines: number;
  },
): Promise<Outline | null> {
  const found = text ? inOneScript(text) : null;
  if (!found) return null;
  const shape = await shaperFor(found.script, weight);

  let size = sizes[0] ?? 32;
  let fitted = { lines: [found.text], isWhole: false };
  for (size of sizes) {
    fitted = toLines(found.text, shape, width / size, most);
    const widest = Math.max(
      ...fitted.lines.map((line) => widthOf(shape(line))),
    );
    if (fitted.isWhole && widest <= width / size) break;
  }
  const rows = fitted.lines.map(shape);
  if (rows.some((row) => row.some(({ id }) => id === 0))) return null;

  const pitch = 1.32;
  const spaces = rows.map(spaceOf);
  const left = Math.min(...spaces.map((space) => space.left));
  const right = Math.max(...spaces.map((space) => space.right));
  const top = spaces[0]?.top ?? 0;
  const bottom = (rows.length - 1) * pitch - (spaces.at(-1)?.bottom ?? 0);
  const paths = rows.flatMap((row, index) =>
    row.map(({ id, font, unit, x, y }) => {
      const at = `translate(${x} ${index * pitch - y}) scale(${unit} ${-unit})`;
      return `<path transform="${at}" d="${font.glyphToPath(id)}"/>`;
    }),
  );
  // One word can be wider than its place.
  const scale = Math.min(size, width / (right - left));
  const box = { width: right - left, height: top + bottom };
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${box.width * scale}" height="${box.height * scale}" viewBox="${left} ${-top} ${box.width} ${box.height}" fill="${color}">${paths.join("")}</svg>`;
  return {
    src: `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`,
    width: Math.ceil(box.width * scale),
    height: Math.ceil(box.height * scale),
  };
}
