"use client";

import { useEffect, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { ArrowLeft, AlertCircle } from "lucide-react";

import { MediaPlayer, MediaProvider } from "@vidstack/react";
import {
  PlyrLayout,
  plyrLayoutIcons,
} from "@vidstack/react/player/layouts/plyr";

import "@vidstack/react/player/styles/plyr/theme.css";

import { Button } from "@tutly/ui/button";
import { Card } from "@tutly/ui/card";
import { EmptyState } from "@tutly/ui/empty-state";
import { PageHeader } from "@tutly/ui/page-header";
import { Skeleton } from "@tutly/ui/skeleton";

import { getOfflineVideo, type OfflineVideoMeta } from "@/lib/offline-video";
import { PlayerWatermark } from "@/components/PlayerWatermark";

export default function OfflinePlayerPage() {
  const router = useRouter();
  const params = useSearchParams();
  const videoId = params.get("videoId");

  const [meta, setMeta] = useState<OfflineVideoMeta | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!videoId) {
      setError("No video ID provided");
      return;
    }
    void (async () => {
      const m = await getOfflineVideo(videoId);
      if (!m) {
        setError("This video isn't saved on this device.");
        return;
      }
      setMeta(m);
    })();
  }, [videoId]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow={
          <button
            type="button"
            onClick={() => router.back()}
            className="hover:text-foreground inline-flex cursor-pointer items-center gap-1 transition-colors"
          >
            <ArrowLeft className="size-3.5" />
            Back to downloads
          </button>
        }
        title={meta?.classTitle ?? "Offline playback"}
        description="Playing from this device. No connection needed."
      />
      <div className="flex justify-center">
        {error ? (
          <Card className="w-full">
            <EmptyState
              icon={<AlertCircle />}
              title={error}
              description="Download the class again from its page while you are online."
              action={
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => router.back()}
                >
                  Go back
                </Button>
              }
            />
          </Card>
        ) : !meta ? (
          <Skeleton className="-mx-4 aspect-video w-auto max-w-5xl flex-1 rounded-none sm:mx-0 sm:rounded-xl" />
        ) : (
          <div
            className="relative -mx-4 aspect-video w-auto max-w-5xl flex-1 overflow-hidden bg-black sm:mx-0 sm:rounded-xl"
            style={
              {
                "--plyr-color-main": "var(--primary)",
                "--plyr-video-control-color": "rgba(255,255,255,0.92)",
                "--plyr-range-thumb-background": "var(--primary)",
              } as React.CSSProperties
            }
          >
            <MediaPlayer
              src={{
                src: meta.localPlaylistUri,
                type: "application/x-mpegurl",
              }}
              playsInline
              load="visible"
              streamType="on-demand"
              viewType="video"
              storage={`tutly-offline-${meta.videoId}`}
              className="h-full w-full"
            >
              <MediaProvider />
              <PlyrLayout icons={plyrLayoutIcons} />
            </MediaPlayer>
            {meta.viewerLabel ? (
              <PlayerWatermark label={meta.viewerLabel} />
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}
