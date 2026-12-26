import type { Look } from "./looks";
import { fitWords } from "./lines";

export type Form = "post" | "story";

export interface Card {
  form: Form;
  look: Look;
  /** "Ananya’s week". */
  heading: string;
  dates: string;
  words: string;
  small: string;
  days: readonly number[];
  /** What a friend can do, and where. */
  ask: string;
  link: string;
  photo: HTMLImageElement | null;
  crest: HTMLImageElement | null;
  /** The font of the page. */
  font: string;
}

export const WIDTH = 1080;
export const HEIGHTS: Record<Form, number> = { post: 1350, story: 1920 };

const EDGE = 64;
const INSIDE = WIDTH - 2 * EDGE;
const LETTERS = "MTWTFSS";
/** Its letters hold together only without space between them. */
const JOINED = /\p{Script=Arabic}/u;
/** The first letter decides on which side a text begins. */
const FROM_RIGHT = /^\P{L}*\p{Script=Arabic}/u;

/**
 * Other apps cover the ends of a story, so no words stand there. `words` and
 * `alone` are the heights for the large words, with and without a photo; the
 * small line and the highest day follow right below.
 */
const PLACES = {
  post: {
    top: 64,
    band: 158,
    free: 0,
    words: 550,
    alone: 437,
    largest: 206,
    bars: 350,
    barsAlone: 470,
    barsWidth: 504,
    window: { width: 404, height: 452 },
    small: 590,
  },
  story: {
    top: 150,
    band: 300,
    free: 110,
    words: 740,
    alone: 600,
    largest: 264,
    bars: 520,
    barsAlone: 660,
    barsWidth: 478,
    window: { width: 440, height: 600 },
    small: 520,
  },
} as const;

type Pen = CanvasRenderingContext2D;

interface Style {
  size: number;
  weight: number;
  font: string;
  /** Between letters, as a part of the size. */
  tight?: number;
}

function set(pen: Pen, { size, weight, font, tight = 0 }: Style) {
  pen.font = `${weight} ${size}px ${font}`;
  pen.letterSpacing = `${size * tight}px`;
}

/** Smaller, and at the very end shorter, until it fits. */
function fitLine(pen: Pen, text: string, style: Style, width: number) {
  let { size } = style;
  set(pen, style);
  while (pen.measureText(text).width > width && size > style.size * 0.68) {
    size -= 1;
    set(pen, { ...style, size });
  }
  let shown = text;
  while (pen.measureText(shown).width > width && shown.length > 1)
    shown = `${shown.replace(/…$/, "").slice(0, -1).trimEnd()}…`;
  return shown;
}

function drawDays(
  pen: Pen,
  { days, look, font }: Card,
  place: { left: number; width: number; bottom: number; height: number },
  isAlone: boolean,
) {
  const gap = isAlone ? 14 : 13;
  const width = (place.width - 6 * gap) / 7;
  const most = Math.max(...days, 1);
  const isEven = days.every((count) => count === most);
  const best = isEven ? -1 : days.indexOf(most);
  const [number, letter] = isAlone ? [50, 28] : [31, 23];
  pen.textAlign = "center";
  days.forEach((count, index) => {
    const left = place.left + index * (width + gap);
    const middle = left + width / 2;
    if (count === 0) {
      const line = isAlone ? 5 : 4;
      pen.beginPath();
      pen.arc(
        middle,
        place.bottom - width / 2,
        (width - line) / 2,
        0,
        2 * Math.PI,
      );
      pen.lineWidth = line;
      pen.strokeStyle = look.bar;
      pen.stroke();
      pen.fillStyle = look.ink;
      set(pen, { size: letter, weight: 650, font });
      pen.textBaseline = "middle";
      pen.fillText(LETTERS[index]!, middle, place.bottom - width / 2);
      return;
    }
    const height =
      place.height * (0.34 + 0.66 * (count / most)) * (isEven ? 0.62 : 1);
    const isBest = index === best;
    pen.beginPath();
    pen.roundRect(left, place.bottom - height, width, height, width / 2);
    pen.fillStyle = isBest ? look.best : look.bar;
    pen.fill();
    pen.fillStyle = isBest ? look.onBest : look.onBar;
    pen.textBaseline = "alphabetic";
    set(pen, { size: letter, weight: 650, font });
    pen.fillText(LETTERS[index]!, middle, place.bottom - (isAlone ? 32 : 19));
    // Long numbers, such as minutes, get smaller letters.
    const text = String(count);
    const size = text.length > 2 ? number * 0.72 : number;
    set(pen, { size, weight: 700, font, tight: -0.04 });
    pen.fillText(
      text,
      middle,
      place.bottom - height + (isAlone ? 30 : 17) + number * 0.86,
    );
  });
  pen.textAlign = "left";
  pen.textBaseline = "alphabetic";
}

/** Fills the place like a photo in a frame. */
function drawCovering(
  pen: Pen,
  picture: HTMLImageElement,
  place: { left: number; top: number; width: number; height: number },
) {
  const { naturalWidth: width, naturalHeight: height } = picture;
  const scale = Math.max(place.width / width, place.height / height);
  const [shownWidth, shownHeight] = [place.width / scale, place.height / scale];
  pen.drawImage(
    picture,
    (width - shownWidth) / 2,
    // Faces are in the upper half.
    (height - shownHeight) / 3,
    shownWidth,
    shownHeight,
    place.left,
    place.top,
    place.width,
    place.height,
  );
}

/** The whole card, 1080 wide. The page shows the same picture smaller. */
export function drawCard(pen: Pen, card: Card) {
  const { form, look, font, photo, crest } = card;
  const place = PLACES[form];
  const height = HEIGHTS[form];
  const isAlone = photo === null;
  const floor = height - place.band;
  const words = (style: Omit<Style, "font">) => ({ ...style, font });

  pen.save();
  pen.fillStyle = look.ground;
  pen.fillRect(0, 0, WIDTH, height);
  pen.fillStyle = look.ink;
  pen.textBaseline = "alphabetic";

  let line = place.top + 33;
  pen.textAlign = "right";
  set(pen, words({ size: 34, weight: 500, tight: -0.02 }));
  const datesWidth = pen.measureText(card.dates).width;
  pen.fillText(card.dates, WIDTH - EDGE, line);
  pen.textAlign = "left";
  const heading = words({ size: 34, weight: 700, tight: -0.02 });
  const headingText = fitLine(
    pen,
    card.heading,
    heading,
    INSIDE - datesWidth - 40,
  );
  pen.fillText(headingText, EDGE, line);

  const isJoined = JOINED.test(card.words);
  const large = { weight: 700, tight: isJoined ? 0 : -0.052 };
  const {
    lines,
    size,
    baselines,
    height: wordsHeight,
  } = fitWords(
    card.words,
    {
      width: INSIDE,
      height: isAlone ? place.alone : place.words,
      largest: place.largest,
    },
    (text) => {
      set(pen, words({ size: 100, ...large }));
      const {
        width,
        actualBoundingBoxAscent: up,
        actualBoundingBoxDescent: down,
      } = pen.measureText(text);
      return { width: width / 100, up: up / 100, down: down / 100 };
    },
  );
  set(pen, words({ size, ...large }));
  // Between the ordinary bold and what the drawing asks for.
  pen.lineWidth = size * 0.012;
  pen.lineJoin = "round";
  pen.strokeStyle = look.ink;
  const top = place.top + 87;
  const isFromRight = FROM_RIGHT.test(card.words);
  const from = isFromRight ? WIDTH - EDGE : EDGE - size * 0.045;
  pen.textAlign = isFromRight ? "right" : "left";
  pen.direction = isFromRight ? "rtl" : "ltr";
  lines.forEach((text, index) => {
    const base = top + size * baselines[index]!;
    pen.fillText(text, from, base);
    pen.strokeText(text, from, base);
  });
  pen.textAlign = "left";
  pen.direction = "ltr";
  line = top + size * wordsHeight;

  if (card.small) {
    const small = words({ size: 36, weight: 600, tight: -0.025 });
    const text = fitLine(
      pen,
      card.small,
      small,
      isAlone ? INSIDE : place.small,
    );
    pen.fillText(text, EDGE, line + 34 + 35);
  }

  if (photo) {
    const { width, height: tall } = place.window;
    const spot = {
      left: WIDTH - EDGE - width,
      top: floor - tall,
      width,
      height: tall,
    };
    pen.save();
    pen.beginPath();
    pen.roundRect(spot.left, spot.top, width, tall, [
      width / 2,
      width / 2,
      0,
      0,
    ]);
    pen.fillStyle = look.best;
    pen.fill();
    pen.clip();
    drawCovering(pen, photo, spot);
    pen.restore();
  }

  drawDays(
    pen,
    card,
    {
      left: isAlone ? 40 : EDGE,
      width: isAlone ? WIDTH - 80 : place.barsWidth,
      bottom: floor - 34,
      height: isAlone ? place.barsAlone : place.bars,
    },
    isAlone,
  );

  pen.fillStyle = look.bar;
  pen.fillRect(0, floor, WIDTH, place.band);
  const middle = floor + (place.band - place.free) / 2;
  pen.beginPath();
  pen.roundRect(EDGE, middle - 37, 74, 74, 21);
  pen.fillStyle = "#ffffff";
  pen.fill();
  if (crest) pen.drawImage(crest, EDGE + 9.5, middle - 27.5, 55, 55);
  pen.fillStyle = look.onBar;
  const beside = EDGE + 94;
  const room = WIDTH - EDGE - beside;
  const ask = words({ size: 30, weight: 700, tight: -0.015 });
  pen.fillText(fitLine(pen, card.ask, ask, room), beside, middle - 8);
  const link = words({ size: 30, weight: 500, tight: -0.015 });
  pen.fillText(fitLine(pen, card.link, link, room), beside, middle + 31);
  pen.restore();
}
