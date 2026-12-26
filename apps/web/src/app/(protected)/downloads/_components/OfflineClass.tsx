"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

import { PlayerProvider } from "@/components/player/context";
import { PlayerBar } from "@/components/player/PlayerBar";
import { createPlayer } from "@/components/player/player-store";
import { UploadPicture } from "@/components/player/UploadPicture";
import { useFullScreen } from "@/components/player/use-full-screen";
import { usePlayerKeys } from "@/components/player/use-player-keys";
import { PlayerWatermark } from "@/components/PlayerWatermark";
import { useHeading } from "@/components/shell/heading";
import { getOfflineVideo, type OfflineVideoMeta } from "@/lib/offline-video";
import { Button } from "@tutly/ui/button";
import { EmptyPage } from "@tutly/ui/empty-page";
import { Skeleton } from "@tutly/ui/skeleton";
import { cn } from "@tutly/utils";
import { classTitle } from "@tutly/utils/titles";

const placeKey = (videoId: string) => `tutly-offline-${videoId}`;
const SAVE_EVERY_SEC = 5;

/** Plays a stored recording. Nothing here asks the server. */
export default function OfflineClass({ videoId }: { videoId: string | null }) {
  useHeading("Downloads", "/downloads");
  const [video, setVideo] = useState<OfflineVideoMeta | null | undefined>();
  useEffect(() => {
    void (videoId ? getOfflineVideo(videoId) : Promise.resolve(null))
      .catch(() => null)
      .then((found) => setVideo(found ?? null));
  }, [videoId]);

  if (video === undefined) {
    return (
      <Skeleton
        aria-busy
        className="md:rounded-panel mx-auto aspect-video max-w-[58rem] rounded-none max-md:-mx-4"
      />
    );
  }
  if (!video) {
    return (
      <EmptyPage
        thing="hourglass"
        title="Not on this phone"
        className="mx-auto max-w-[73.5rem]"
        action={
          <Button asChild>
            <Link href="/downloads">All downloads</Link>
          </Button>
        }
      >
        This video was deleted, or it was stored on another phone.
      </EmptyPage>
    );
  }
  return <Playing video={video} />;
}

function Playing({ video }: { video: OfflineVideoMeta }) {
  const { videoId, localPlaylistUri, viewerLabel } = video;
  const [player] = useState(createPlayer);
  const [startAtSec] = useState(
    () => Number(localStorage.getItem(placeKey(videoId))) || null,
  );
  const { ref, mode, toggle } = useFullScreen<HTMLElement>();
  usePlayerKeys(player, [], toggle);

  useEffect(() => {
    let saved = 0;
    return player.subscribe(() => {
      const { positionSec, hasStarted, hasEnded } = player.getState();
      if (!hasStarted) return;
      if (!hasEnded && Math.abs(positionSec - saved) < SAVE_EVERY_SEC) return;
      saved = positionSec;
      // From the start again after the end.
      localStorage.setItem(
        placeKey(videoId),
        String(hasEnded ? 0 : Math.floor(positionSec)),
      );
    });
  }, [player, videoId]);

  const title = video.classTitle ? classTitle(video.classTitle) : "A class";
  return (
    <PlayerProvider value={player}>
      <div className="mx-auto max-w-[58rem] max-md:-mx-4">
        <section
          ref={ref}
          aria-label="Video"
          className={cn(
            "md:rounded-panel isolate flex flex-col overflow-hidden bg-[#131313] text-white",
            mode && "rounded-none!",
            mode === "PAGE" && "fixed! inset-0! z-50 m-0!",
          )}
        >
          <div
            className={cn(
              "relative bg-[#1a1a1a]",
              mode ? "min-h-0 flex-1" : "aspect-video",
            )}
          >
            <UploadPicture
              src={localPlaylistUri}
              isLocal
              title={title}
              poster={null}
              captionsUrl={null}
              startAtSec={startAtSec}
            />
            {viewerLabel && <PlayerWatermark label={viewerLabel} />}
          </div>
          <PlayerBar
            chapters={[]}
            resumeAtSec={startAtSec}
            resumeInBar
            end={<span className="truncate font-semibold">That was all</span>}
            isFull={mode !== null}
            onFull={toggle}
          />
        </section>
        <h1 className="mt-4 text-[1.375rem] leading-tight font-[650] tracking-[-0.035em] text-balance max-md:mx-4 md:text-[1.625rem]">
          {title}
        </h1>
      </div>
    </PlayerProvider>
  );
}
