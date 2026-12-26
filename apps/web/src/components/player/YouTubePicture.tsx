"use client";

import { useEffect, useRef } from "react";

import { usePlayer } from "./context";

interface YouTubePlayer {
  getDuration: () => number;
  getCurrentTime: () => number;
  getVolume: () => number;
  isMuted: () => boolean;
  setVolume: (volume: number) => void;
  mute: () => void;
  unMute: () => void;
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  cueVideoById: (video: { videoId: string; startSeconds: number }) => void;
  setPlaybackRate: (rate: number) => void;
  destroy: () => void;
}

interface YouTubeEvent {
  target: YouTubePlayer;
  data: number;
}

interface YouTubeApi {
  Player: new (
    element: HTMLElement,
    config: {
      width: string;
      height: string;
      videoId: string;
      host?: string;
      playerVars: Record<string, number | string>;
      events: Record<string, (event: YouTubeEvent) => void>;
    },
  ) => YouTubePlayer;
}

/** Numbers YouTube's player reports. */
const ENDED = 0;
const PLAYING = 1;
const PAUSED = 2;
const BUFFERING = 3;

const FOLLOW_MS = 250;

let loading: Promise<YouTubeApi> | null = null;

export function loadYouTube(): Promise<YouTubeApi> {
  const page = window as unknown as {
    YT?: Partial<YouTubeApi>;
    onYouTubeIframeAPIReady?: () => void;
  };
  if (page.YT?.Player) return Promise.resolve(page.YT as YouTubeApi);
  loading ??= new Promise((resolve, reject) => {
    const before = page.onYouTubeIframeAPIReady;
    page.onYouTubeIframeAPIReady = () => {
      before?.();
      resolve(page.YT as YouTubeApi);
    };
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.onerror = () => {
      loading = null;
      reject(new Error("YouTube did not load"));
    };
    document.head.append(script);
  });
  return loading;
}

const wordsFor = (code: number) =>
  code === 101 || code === 150
    ? "The owner does not allow this video on other pages."
    : code === 100
      ? "This video was removed, or it is private."
      : "YouTube could not play this video.";

/**
 * YouTube's own player without its controls. Nothing may lie on top of it, not
 * even at the edge, so everything else is in the bar.
 */
export function YouTubePicture({
  id,
  title,
  startAtSec,
}: {
  id: string;
  title: string;
  /** `undefined` until it is known. */
  startAtSec: number | null | undefined;
}) {
  const player = usePlayer();
  const frame = useRef<HTMLDivElement>(null);
  const startAt = useRef(0);
  const youTube = useRef<YouTubePlayer | null>(null);

  useEffect(() => {
    let isGone = false;
    let timer: ReturnType<typeof setInterval> | undefined;
    let detach = () => {};
    // The API puts its frame in the place of this element.
    const place = document.createElement("div");
    frame.current?.append(place);

    const follow = () => {
      const target = youTube.current;
      if (!target) return;
      const lengthSec = target.getDuration() || 0;
      player.set({
        positionSec: target.getCurrentTime() || 0,
        ...(lengthSec > 0 && { lengthSec }),
      });
    };

    const start = async () => {
      const api = await loadYouTube();
      if (isGone) return;
      new api.Player(place, {
        width: "100%",
        height: "100%",
        videoId: id,
        playerVars: {
          controls: 0,
          disablekb: 1,
          fs: 0,
          iv_load_policy: 3,
          playsinline: 1,
          rel: 0,
          origin: window.location.origin,
        },
        events: {
          onReady: ({ target }) => {
            if (isGone) return target.destroy();
            youTube.current = target;
            detach = player.attach({
              play: () => target.playVideo(),
              pause: () => target.pauseVideo(),
              seek: (second) => {
                // Before the first play, seeking would start the video.
                if (player.getState().hasStarted) target.seekTo(second, true);
                else target.cueVideoById({ videoId: id, startSeconds: second });
              },
              setSpeed: (speed) => target.setPlaybackRate(speed),
              setVolume: (volume) => {
                target.setVolume(Math.round(volume * 100));
                if (volume > 0) target.unMute();
                player.set({ volume, isMuted: volume === 0 });
              },
              setMuted: (isMuted) => {
                if (isMuted) target.mute();
                else target.unMute();
                player.set({ isMuted });
              },
            });
            player.set({
              isReady: true,
              lengthSec: target.getDuration() || 0,
              volume: target.getVolume() / 100,
              isMuted: target.isMuted(),
            });
            if (startAt.current > 0) player.seek(startAt.current);
          },
          onStateChange: ({ data }) => {
            const isRunning = data === PLAYING || data === BUFFERING;
            clearInterval(timer);
            if (isRunning) timer = setInterval(follow, FOLLOW_MS);
            if (data === PLAYING) player.set({ hasStarted: true });
            if (isRunning || data === PAUSED || data === ENDED) follow();
            player.set({
              isPlaying: isRunning,
              isWaiting: data === BUFFERING,
              hasEnded: data === ENDED,
            });
          },
          onPlaybackRateChange: ({ data }) => player.set({ speed: data }),
          onError: ({ data }) => player.set({ error: wordsFor(data) }),
        },
      });
    };
    start().catch(() => {
      if (!isGone) player.set({ error: "YouTube is not reachable." });
    });

    return () => {
      isGone = true;
      clearInterval(timer);
      detach();
      youTube.current?.destroy();
      youTube.current = null;
      place.remove();
    };
  }, [id, player]);

  // The place is known a moment after the page. Playing already wins.
  useEffect(() => {
    if (!startAtSec) return;
    startAt.current = startAtSec;
    const { isReady, hasStarted } = player.getState();
    if (isReady && !hasStarted) player.seek(startAtSec);
  }, [player, startAtSec]);

  return (
    <div
      ref={frame}
      role="group"
      aria-label={title}
      className="absolute inset-0 [&>iframe]:size-full"
    />
  );
}
