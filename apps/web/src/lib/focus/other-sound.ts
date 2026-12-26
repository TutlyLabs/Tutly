/** Players that are playing: videos on the page, and those inside a frame. */
const videos = new Set<HTMLMediaElement>();
const frames = new Set<MessageEventSource>();

const YOUTUBE = /^https:\/\/www\.youtube(-nocookie)?\.com$/;
const PLAYING = 1;

/** The player of YouTube tells the page what it does. */
function stateIn(data: unknown): number | null {
  if (typeof data !== "string" || !data.includes("tate")) return null;
  try {
    const { event, info } = JSON.parse(data) as {
      event?: string;
      info?: number | { playerState?: number };
    };
    if (event === "onStateChange" && typeof info === "number") return info;
    if (typeof info === "object") return info.playerState ?? null;
  } catch {
    // Not a message of the player.
  }
  return null;
}

export function watchOtherSound(): () => void {
  const onPlay = ({ target }: Event) => {
    if (target instanceof HTMLMediaElement) videos.add(target);
  };
  const onMessage = ({ origin, source, data }: MessageEvent) => {
    if (!source || !YOUTUBE.test(origin)) return;
    const state = stateIn(data);
    if (state === PLAYING) frames.add(source);
    else if (state !== null) frames.delete(source);
  };
  // These events do not bubble.
  document.addEventListener("play", onPlay, true);
  window.addEventListener("message", onMessage);
  return () => {
    document.removeEventListener("play", onPlay, true);
    window.removeEventListener("message", onMessage);
    videos.clear();
    frames.clear();
  };
}

/** A player that has left the page no longer says so. */
export function isOtherSoundOn(): boolean {
  for (const video of videos)
    if (video.paused || !video.isConnected) videos.delete(video);
  if (frames.size > 0) {
    const present = new Set(
      [...document.querySelectorAll("iframe")].map(
        (frame) => frame.contentWindow,
      ),
    );
    for (const frame of frames)
      if (!present.has(frame as Window)) frames.delete(frame);
  }
  return frames.size > 0 || [...videos].some(({ muted }) => !muted);
}
