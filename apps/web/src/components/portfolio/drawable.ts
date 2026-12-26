/** What the font of the share picture has. Everything else is left out. */
const MISSING =
  /[^\u0020-\u007e\u00a0-\u00a3\u00a5\u00a7-\u00ab\u00ae-\u00b4\u00b6-\u00ff\u0131\u0152\u0153\u2013\u2014\u2018-\u201a\u201c-\u201e\u2022\u2026\u20ac\u2122]/gu;

const letters = (text: string) => text.match(/[\p{L}\p{M}]/gu)?.length ?? 0;

/**
 * The renderer asks a font service outside for characters it does not have, and
 * would send it parts of a name. So it only ever gets what our own font can
 * draw. Signs may go missing; `null` when the words themselves would.
 */
export function drawable(text: string | null | undefined): string | null {
  if (!text) return null;
  const flat = text.normalize("NFC").replace(/\s+/g, " ").trim();
  const left = flat.replace(MISSING, "").replace(/ +/g, " ").trim();
  return left && letters(left) >= letters(flat) * 0.8 ? left : null;
}
