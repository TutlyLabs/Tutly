import { askServer } from "@/trpc/react";

export type News = "room" | "chat";

interface Line {
  onNews: (news: News) => void;
  /** Without a line the page asks by itself from time to time. */
  onLive: (isLive: boolean) => void;
}

const SHORTEST_MS = 1_000;
const LONGEST_MS = 30_000;

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => {
      clearTimeout(timer);
      resolve();
    });
  });

/** The room is closed, or not theirs. Asking again does not help. */
const isRefused = (status: number) =>
  status === 401 || status === 403 || status === 404;

/** "event: chat" of an event stream, whose parts can end anywhere. */
export function createReader(onNews: (news: News) => void) {
  let rest = "";
  return (text: string) => {
    const lines = (rest + text).split("\n");
    rest = lines.pop() ?? "";
    for (const line of lines) {
      const news = /^event: (room|chat)$/.exec(line)?.[1];
      if (news) onNews(news as News);
    }
  };
}

/** Stays connected to a room until it is hung up. */
export function openLine(roomId: string, { onNews, onLive }: Line): () => void {
  const stop = new AbortController();
  const { signal } = stop;

  async function listen(): Promise<"REFUSED" | "OVER"> {
    const answer = await askServer(
      `/api/rooms/live?room=${encodeURIComponent(roomId)}`,
      { signal },
    );
    if (isRefused(answer.status)) return "REFUSED";
    if (!answer.ok || !answer.body) throw new Error("No line to the room");
    onLive(true);
    const reader = answer.body.pipeThrough(new TextDecoderStream()).getReader();
    const read = createReader(onNews);
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return "OVER";
      read(value);
    }
  }

  void (async () => {
    let wait = SHORTEST_MS;
    while (!signal.aborted) {
      const startedAt = Date.now();
      const end = await listen().catch(() => "LOST" as const);
      if (signal.aborted) return;
      onLive(false);
      if (end === "REFUSED") {
        // The page then hears why.
        onNews("room");
        return;
      }
      // Not everybody at once after a server has stopped.
      wait = Date.now() - startedAt > LONGEST_MS ? SHORTEST_MS : wait;
      await sleep(wait * (0.5 + Math.random()), signal);
      wait = Math.min(wait * 2, LONGEST_MS);
    }
  })();
  return () => stop.abort();
}
