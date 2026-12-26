import { describe, expect, it, vi } from "vitest";

import { glyphsOf, inOneScript, outline } from "./outline";

vi.mock("server-only", () => ({}));

const NAMES = {
  devanagari: "कृष्णा त्रिपाठी",
  bengali: "প্রিয়াঙ্কা চট্টোপাধ্যায়",
  gurmukhi: "ਹਰਪ੍ਰੀਤ ਸਿੰਘ",
  gujarati: "પ્રિયંકા ત્રિવેદી",
  oriya: "ପ୍ରିୟଙ୍କା ମିଶ୍ର",
  tamil: "தமிழ்ச்செல்வி கோபால்",
  telugu: "శ్రీలక్ష్మి సత్యనారాయణ",
  kannada: "ಶ್ರೀನಿವಾಸ ಕೃಷ್ಣ",
  malayalam: "ശ്രീലക്ഷ്മി കൃഷ്ണൻ",
};
const STYLE = {
  sizes: [58, 42],
  weight: 700,
  color: "#000",
  width: 480,
  lines: 3,
} as const;

describe("a name in its own script", () => {
  it.each(Object.entries(NAMES))("is drawn in %s", async (script, name) => {
    expect(inOneScript(name)).toEqual({ script, text: name.normalize("NFC") });
    const glyphs = await glyphsOf(name);
    expect(glyphs).not.toContain(0);
    const drawn = await outline(name, STYLE);
    expect(drawn?.src).toMatch(/^data:image\/svg\+xml;base64,/);
    expect(drawn?.width).toBeLessThanOrEqual(STYLE.width);
  });

  it("has its letters joined and in the right order", async () => {
    // Three signs become one, and the vowel goes in front of its letter.
    expect(await glyphsOf("क्ष")).toHaveLength(1);
    const [letter] = await glyphsOf("क");
    expect((await glyphsOf("कि"))[1]).toBe(letter);
  });

  it("is spelled the same after a word in Latin letters", async () => {
    const alone = await glyphsOf(NAMES.gurmukhi);
    const after = await glyphsOf(`By ${NAMES.gurmukhi}`);
    expect(after.slice(-alone.length)).toEqual(alone);
  });

  it("is left alone when our fonts would lose a part of it", async () => {
    for (const text of ["李小龍", "Ananya", "", "आशा తెలుగు"])
      expect(await outline(text, STYLE)).toBeNull();
  });
});
