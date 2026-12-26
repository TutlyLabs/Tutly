import { describe, expect, it } from "vitest";

import type { Card } from "./draw";
import { drawCard, WIDTH } from "./draw";
import { LOOKS } from "./looks";

interface Written {
  text: string;
  x: number;
  align: string;
  direction: string;
}

/** Draws a card and keeps what was written, and where. */
function written(words: string): Written[] {
  const found: Written[] = [];
  const state: Record<string, unknown> = { direction: "ltr" };
  const pen = new Proxy(state, {
    get: (_, name: string) => {
      if (name === "measureText")
        return (text: string) => ({
          width: text.length * 40,
          actualBoundingBoxAscent: 80,
          actualBoundingBoxDescent: 30,
        });
      if (name === "fillText")
        return (text: string, x: number) =>
          found.push({
            text,
            x,
            align: String(state.textAlign),
            direction: String(state.direction),
          });
      return name in state ? state[name] : () => undefined;
    },
  }) as unknown as CanvasRenderingContext2D;
  const card: Card = {
    form: "post",
    look: LOOKS[0]!,
    heading: "Ananya’s week",
    dates: "14 to 20 December",
    words,
    small: "25 things done",
    days: [1, 0, 0, 0, 0, 0, 0],
    ask: "See what I do",
    link: "tutly.in",
    photo: null,
    crest: null,
    font: "sans-serif",
  };
  drawCard(pen, card);
  return found;
}

describe("the large words of a card", () => {
  it("begin on the right in Urdu, and nothing else does", () => {
    const all = written("میں نے پورا باب پڑھ لیا۔");
    const large = all.filter(({ text }) => /\p{Script=Arabic}/u.test(text));
    expect(large.length).toBeGreaterThan(0);
    for (const one of large)
      expect(one).toMatchObject({
        x: WIDTH - 64,
        align: "right",
        direction: "rtl",
      });
    expect(all.find(({ text }) => text === "25 things done")).toMatchObject({
      x: 64,
      align: "left",
      direction: "ltr",
    });
  });

  it.each(["I read the chapter", "मैंने पूरा अध्याय पढ़ लिया", "The word باب"])(
    "begin on the left: %s",
    (words) => {
      const line = written(words).find(({ text }) => words.startsWith(text));
      expect(line).toMatchObject({ align: "left", direction: "ltr" });
      expect(line!.x).toBeLessThan(65);
    },
  );
});
