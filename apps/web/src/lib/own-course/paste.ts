import { recogniseLink } from "@tutly/utils/video-link";

/** Lists that YouTube makes for one person. Nobody else can open them. */
const PERSONAL_LIST = /^(?:RD|WL$|LL$|LM$)/;

export interface Paste {
  /** The id of a whole playlist. */
  playlist: string | null;
  /** Videos in their order, each one once, in one way of writing. */
  videos: string[];
  /** Lines that are something else. */
  others: string[];
}

const listOf = (url: string) => {
  const id = new URL(url).searchParams.get("list");
  return id && !PERSONAL_LIST.test(id) ? id : null;
};

/** What was pasted: one playlist, or videos with one link per line. */
export function readPaste(text: string): Paste {
  const parts = text.split(/\s+/).filter(Boolean);
  const videos = new Set<string>();
  const others: string[] = [];
  let playlist: string | null = null;
  for (const part of parts) {
    const link = recogniseLink(part);
    const isPlaylist = link?.kind === "NOT_A_VIDEO" && link.what === "PLAYLIST";
    if (isPlaylist && listOf(link.url)) playlist ??= listOf(link.url);
    else if (link?.kind === "YOUTUBE" || link?.kind === "DRIVE")
      videos.add(link.url);
    else others.push(part);
  }
  return { playlist, videos: [...videos], others };
}

/** A video that was opened from a playlist carries the list with it. */
export function listAround(text: string): string | null {
  const link = recogniseLink(text.trim());
  if (link?.kind !== "YOUTUBE") return null;
  const url = text.trim();
  return listOf(/^https?:/i.test(url) ? url : `https://${url}`);
}

export const playlistUrl = (id: string) =>
  `https://www.youtube.com/playlist?list=${id}`;
export const videoUrl = (id: string) => `https://www.youtube.com/watch?v=${id}`;
