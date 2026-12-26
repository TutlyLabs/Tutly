import { recogniseLink } from "@tutly/utils/video-link";

import type { FoundVideo } from "../../schemas/own-course";
import { isPlaylist, lookUp } from "../classroom/look-up";

/** Asked at the same time, so that one paste is no burst. */
const AT_ONCE = 5;

async function lookUpVideo(link: string): Promise<FoundVideo> {
  const found = recogniseLink(link);
  const kind = isPlaylist(found)
    ? ("PLAYLIST" as const)
    : found?.kind === "YOUTUBE" || found?.kind === "DRIVE"
      ? found.kind
      : null;
  if (!found || !kind)
    return { link, kind: null, title: null, madeBy: null, access: "UNKNOWN" };
  return { link: found.url, kind, ...(await lookUp(found)) };
}

/** What each pasted link is, in the same order. */
export async function lookUpVideos(
  links: readonly string[],
): Promise<FoundVideo[]> {
  const answers: FoundVideo[] = [];
  for (let from = 0; from < links.length; from += AT_ONCE) {
    const part = links.slice(from, from + AT_ONCE);
    answers.push(...(await Promise.all(part.map(lookUpVideo))));
  }
  return answers;
}
