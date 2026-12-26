import { useEffect, useRef, useState } from "react";

import type { RouterOutputs } from "@/trpc/react";
import { api } from "@/trpc/react";

export type FoundVideo = RouterOutputs["ownCourses"]["lookUp"][number];

/** So many at once; the names of a long list appear bit by bit. */
const AT_ONCE = 25;

const unknown = (link: string): FoundVideo => ({
  link,
  kind: null,
  title: null,
  madeBy: null,
  access: "UNKNOWN",
});

/** Name and channel of each link. Every link is asked about once. */
export function useFoundVideos(
  links: readonly string[],
): ReadonlyMap<string, FoundVideo> {
  const { client } = api.useUtils();
  const [found, setFound] = useState<ReadonlyMap<string, FoundVideo>>(
    new Map(),
  );
  const asked = useRef(new Set<string>());
  // Links have no spaces.
  const wanted = links.join(" ");
  useEffect(() => {
    const open = wanted
      .split(" ")
      .filter((link) => link && !asked.current.has(link));
    for (const link of open) asked.current.add(link);
    const ask = async () => {
      for (let from = 0; from < open.length; from += AT_ONCE) {
        const part = open.slice(from, from + AT_ONCE);
        const answers = await client.ownCourses.lookUp
          .query({ links: part })
          .catch(() => part.map(unknown));
        setFound(
          (before) =>
            new Map([
              ...before,
              ...part.map(
                (link, index) =>
                  [link, answers[index] ?? unknown(link)] as const,
              ),
            ]),
        );
      }
    };
    void ask();
  }, [wanted, client]);
  return found;
}
