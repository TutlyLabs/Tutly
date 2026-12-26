import { loadYouTube } from "@/components/player/YouTubePicture";

interface ListPlayer {
  cuePlaylist: (list: { listType: "playlist"; list: string }) => void;
  getPlaylist: () => string[] | null;
  destroy: () => void;
}
interface ListEvent {
  target: ListPlayer;
}
interface ListApi {
  Player: new (
    element: HTMLElement,
    config: {
      width: string;
      height: string;
      playerVars: Record<string, number | string>;
      events: Record<string, (event: ListEvent) => void>;
    },
  ) => ListPlayer;
}

const TIMEOUT_MS = 15_000;
const ASK_AGAIN_MS = 250;

/**
 * The videos of a playlist, as YouTube's own player gives them. The player has to
 * be on the page and large enough to be seen, so it is put into `frame`.
 */
export function readPlaylist(
  id: string,
  frame: HTMLElement,
  signal: AbortSignal,
): Promise<string[]> {
  const place = document.createElement("div");
  frame.append(place);
  let player: ListPlayer | null = null;
  let asking: ReturnType<typeof setInterval> | undefined;
  return new Promise<string[]>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("No answer")), TIMEOUT_MS);
    signal.addEventListener("abort", () => {
      clearTimeout(timer);
      reject(new Error("Not needed any more"));
    });
    const ask = () => {
      const videos = player?.getPlaylist();
      if (!videos?.length) return;
      clearTimeout(timer);
      resolve([...new Set(videos)]);
    };
    loadYouTube()
      .then((api) => {
        if (signal.aborted) return;
        player = new (api as unknown as ListApi).Player(place, {
          width: "100%",
          height: "100%",
          playerVars: { origin: window.location.origin, playsinline: 1 },
          events: {
            onReady: ({ target }) => {
              target.cuePlaylist({ listType: "playlist", list: id });
              asking = setInterval(ask, ASK_AGAIN_MS);
            },
            onError: () => reject(new Error("YouTube refuses this playlist")),
          },
        });
      })
      .catch(reject);
  }).finally(() => {
    clearInterval(asking);
    player?.destroy();
    place.remove();
  });
}
