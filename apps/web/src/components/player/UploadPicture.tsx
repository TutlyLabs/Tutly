"use client";

import "@vidstack/react/player/styles/base.css";
import "@vidstack/react/player/styles/default/captions.css";

import { useEffect, useRef, useState } from "react";
import {
  Captions,
  MediaPlayer,
  MediaProvider,
  Track,
  type MediaPlayerInstance,
} from "@vidstack/react";

import { usePlayer } from "./context";

/** An uploaded class. The picture is ours, so a click on it plays and pauses. */
export function UploadPicture({
  src,
  title,
  poster,
  captionsUrl,
  startAtSec,
  isLocal = false,
}: {
  src: string;
  title: string;
  poster: string | null;
  captionsUrl: string | null;
  /** `undefined` until it is known. */
  startAtSec: number | null | undefined;
  /** Saved on this device. */
  isLocal?: boolean;
}) {
  const player = usePlayer();
  const [media, setMedia] = useState<MediaPlayerInstance | null>(null);
  const hasResumed = useRef(false);

  useEffect(() => {
    if (!media) return;
    hasResumed.current = false;
    const detach = player.attach({
      play: () => void media.play().catch(() => undefined),
      pause: () => void media.pause().catch(() => undefined),
      seek: (second) => {
        media.currentTime = second;
      },
      setSpeed: (speed) => {
        media.playbackRate = speed;
      },
      setVolume: (volume) => {
        media.volume = volume;
        media.muted = volume === 0;
      },
      setMuted: (isMuted) => {
        media.muted = isMuted;
      },
      setCaptions: (isOn) => {
        const track = media.textTracks.getByKind(["captions", "subtitles"])[0];
        if (track) track.mode = isOn ? "showing" : "disabled";
      },
      ...(media.state.canPictureInPicture && {
        openSmallWindow: () => {
          // Some browsers refuse it, and there is nothing to say then.
          void Promise.resolve(
            media.state.pictureInPicture
              ? media.exitPictureInPicture()
              : media.enterPictureInPicture(),
          ).catch(() => undefined);
        },
      }),
    });
    const stop = media.subscribe((state) => {
      // Until the saved place is set, 0:00 is not where the student is.
      const isPlaced = hasResumed.current || state.started;
      player.set({
        isReady: state.canPlay,
        isPlaying: !state.paused,
        isWaiting: state.waiting,
        hasStarted: state.started,
        hasEnded: state.ended,
        lengthSec: state.duration || 0,
        speed: state.playbackRate,
        volume: state.volume,
        isMuted: state.muted,
        captionsOn: state.hasCaptions ? state.textTrack !== null : null,
        error: state.error ? "This video could not be played." : null,
        ...(isPlaced && { positionSec: state.currentTime }),
      });
    });
    return () => {
      stop();
      detach();
    };
  }, [media, player]);

  useEffect(() => {
    if (!media || startAtSec === undefined) return;
    return media.subscribe(({ duration, started }) => {
      if (hasResumed.current || duration <= 0) return;
      hasResumed.current = true;
      // Whoever has pressed play already stays where they are.
      if (startAtSec && startAtSec < duration && !started)
        player.seek(startAtSec);
    });
  }, [media, player, startAtSec]);

  return (
    <MediaPlayer
      ref={setMedia}
      src={{ src, type: "application/x-mpegurl" }}
      title={title}
      poster={poster ?? ""}
      crossOrigin={isLocal ? undefined : true}
      playsInline
      load="visible"
      streamType="on-demand"
      viewType="video"
      storage="tutly-player"
      keyDisabled
      // The styles of the library are stronger than a plain class.
      className="absolute! inset-0 size-full!"
      onClick={player.toggle}
    >
      <MediaProvider className="size-full [&_video]:size-full [&_video]:object-contain">
        {captionsUrl && (
          <Track
            src={captionsUrl}
            kind="captions"
            label="English"
            lang="en"
            type="vtt"
          />
        )}
      </MediaProvider>
      <Captions className="vds-captions" />
    </MediaPlayer>
  );
}
