import { useEffect, useRef } from "react";

import { readPlaylist } from "@/lib/own-course/youtube-playlist";
import { Panel } from "@tutly/ui/panel";

/** YouTube's own player, seen while it tells which videos are in the list. */
export function PlaylistReader({
  id,
  onRead,
  onFail,
}: {
  id: string;
  onRead: (videos: string[]) => void;
  onFail: () => void;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const answer = useRef({ onRead, onFail });
  useEffect(() => {
    answer.current = { onRead, onFail };
  });
  useEffect(() => {
    if (!frame.current) return;
    const stop = new AbortController();
    readPlaylist(id, frame.current, stop.signal).then(
      (videos) => !stop.signal.aborted && answer.current.onRead(videos),
      () => !stop.signal.aborted && answer.current.onFail(),
    );
    return () => stop.abort();
  }, [id]);
  return (
    <Panel className="flex flex-wrap items-center gap-5">
      {/* YouTube asks for at least 200 by 200. */}
      <div
        ref={frame}
        className="bg-track h-50 w-89 max-w-full overflow-hidden rounded-lg [&>iframe]:size-full"
      />
      <div role="status">
        <p className="text-item">Reading the playlist</p>
        <p className="text-muted-foreground text-small">
          YouTube tells us which videos are in it.
        </p>
      </div>
    </Panel>
  );
}
