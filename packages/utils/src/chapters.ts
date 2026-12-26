import { formatDurationSeconds } from "./format";

export interface Chapter {
  /** The second it starts at. */
  at: number;
  title: string;
}

export const MAX_CHAPTERS = 100;
export const MAX_CHAPTER_TITLE = 120;
/** A day of video is more than anyone uploads. */
export const MAX_VIDEO_SEC = 86_400;

const TIME = String.raw`(?:(\d{1,2}):)?(\d{1,3}):([0-5]\d)(?![\d:]|\s*[ap]\.?m\b)`;
const RANGE = String.raw`(?:\s*[-–—]\s*(?:\d{1,2}:)?\d{1,3}:\d{2})?`;
/** "0:00 Intro", "1. [12:30] - Closures", "• 1:02:03 | Questions" */
const TIME_FIRST = new RegExp(
  String.raw`^(?:\d{1,3}[.)]\s+)?[^\p{L}\p{N}]*${TIME}${RANGE}[\s)\]|:.–—-]*(.*)$`,
  "iu",
);
/** "Intro 0:00", "Closures (12:30)" */
const TIME_LAST = new RegExp(
  String.raw`^(.*?)[\s([|:–—-]*\b${TIME}[)\]]?$`,
  "iu",
);

export const cleanTitle = (title: string) =>
  title.replace(/\s+/g, " ").trim().slice(0, MAX_CHAPTER_TITLE).trim();

/** In order, each second once, and only what can be shown. */
export function tidyChapters(chapters: readonly Chapter[]): Chapter[] {
  const byTime = new Map<number, Chapter>();
  for (const chapter of chapters) {
    const at = Math.floor(chapter.at);
    const title = cleanTitle(chapter.title);
    if (title && at >= 0 && at <= MAX_VIDEO_SEC && !byTime.has(at))
      byTime.set(at, { at, title });
  }
  return [...byTime.values()]
    .sort((a, b) => a.at - b.at)
    .slice(0, MAX_CHAPTERS);
}

/** Longer lines are text, and slow to search. */
const MAX_LINE = 300;

const toSeconds = (h = "0", m = "0", s = "0") =>
  Number(h) * 3600 + Number(m) * 60 + Number(s);

const ONLY_TIME = new RegExp(String.raw`^\s*${TIME}\s*$`, "i");

/** "23:10" or "1:02:03" in seconds. `null` when it is not a time. */
export function parseTime(text: string) {
  const [, h, m, s] = ONLY_TIME.exec(text) ?? [];
  return m ? toSeconds(h, m, s) : null;
}

/**
 * Reads lines such as "0:00 Title". A whole video description works as well:
 * lines without a time are left out and counted in `without`.
 */
export function parseChapters(text: string): {
  chapters: Chapter[];
  without: number;
} {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const short = lines.filter((line) => line.length <= MAX_LINE);
  const first = short.flatMap((line) => {
    const [, h, m, s, title = ""] = TIME_FIRST.exec(line) ?? [];
    return m && cleanTitle(title) ? [{ at: toSeconds(h, m, s), title }] : [];
  });
  const last = short.flatMap((line) => {
    const [, title = "", h, m, s] = TIME_LAST.exec(line) ?? [];
    return m && cleanTitle(title) ? [{ at: toSeconds(h, m, s), title }] : [];
  });
  // One time at the end of a line is more likely the hour of a class.
  const found = first.length > 0 || last.length < 2 ? first : last;
  return {
    chapters: tidyChapters(found),
    without: lines.length - found.length,
  };
}

/** The lines to edit, as `parseChapters` reads them. */
export const chaptersAsText = (chapters: readonly Chapter[]) =>
  chapters
    .map(({ at, title }) => `${formatDurationSeconds(at)} ${title}`)
    .join("\n");

/** The chapter that plays at a second. `null` before the first one. */
export function chapterAt(chapters: readonly Chapter[], second: number) {
  let current: Chapter | null = null;
  for (const chapter of chapters) {
    if (chapter.at > second) break;
    current = chapter;
  }
  return current;
}

export interface ChapterPart {
  from: number;
  until: number;
  /** `null` for the time before the first chapter. */
  title: string | null;
}

/** The parts of the bar. Without chapters it is one part. */
export function chapterParts(
  chapters: readonly Chapter[],
  length: number,
): ChapterPart[] {
  if (!(length > 0)) return [];
  const inside = chapters.filter(({ at }) => at < length);
  const starts = [
    ...(inside[0]?.at === 0 ? [] : [{ at: 0, title: null }]),
    ...inside,
  ];
  return starts.map(({ at, title }, index) => ({
    from: at,
    until: starts[index + 1]?.at ?? length,
    title,
  }));
}

/** Nobody watches every second of a chapter. */
const SEEN_SHARE = 0.9;

/** Whether nearly all of a part was watched. `seen` may overlap. */
export function isSeen(
  { from, until }: Pick<ChapterPart, "from" | "until">,
  seen: readonly (readonly [number, number])[],
) {
  let total = 0;
  let reached = from;
  for (const [start, end] of [...seen].sort((a, b) => a[0] - b[0])) {
    const begin = Math.max(start, reached);
    const stop = Math.min(end, until);
    if (stop <= begin) continue;
    total += stop - begin;
    reached = stop;
  }
  return total >= (until - from) * SEEN_SHARE;
}
