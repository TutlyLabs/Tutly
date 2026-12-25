import type { Topic } from "./subject";

/**
 * The photos are licensed for use, not open source, so they live in file
 * storage. Each is stored as `<name>-<width>.avif` and `.webp`.
 */
const BASE = process.env.NEXT_PUBLIC_PHOTO_BASE_URL?.replace(/\/$/, "");
const WIDTHS = [480, 800, 1280, 1680];

const PHOTOS: Record<Topic, { name: string; focus?: string }[]> = {
  web: [
    { name: "web-1", focus: "50% 16%" },
    { name: "web-2" },
    { name: "web-3", focus: "50% 52%" },
  ],
  dsa: [{ name: "dsa-1", focus: "50% 34%" }, { name: "dsa-2" }],
  db: [{ name: "db-1" }, { name: "db-2" }],
  python: [{ name: "python-1" }],
  aptitude: [
    { name: "aptitude-1", focus: "50% 55%" },
    { name: "aptitude-2", focus: "50% 55%" },
  ],
  general: [
    { name: "general-1", focus: "50% 62%" },
    { name: "general-2" },
    { name: "general-3" },
  ],
};

export interface Photo {
  avif: string;
  webp: string;
  fallback: string;
  focus: string;
}

/** The same class always gets the same photo of its subject. */
export function photoFor(
  topic: Topic,
  index: number,
  base = BASE,
): Photo | null {
  if (!base) return null;
  const photos = PHOTOS[topic];
  const { name, focus = "50% 40%" } = photos[index % photos.length]!;
  const set = (type: string) =>
    WIDTHS.map((w) => `${base}/${name}-${w}.${type} ${w}w`).join(", ");
  return {
    avif: set("avif"),
    webp: set("webp"),
    fallback: `${base}/${name}-800.webp`,
    focus,
  };
}

export function indexFromId(id: string) {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return hash;
}
