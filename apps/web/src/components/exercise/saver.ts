import type { Language } from "@tutly/utils/code-run";

export interface Snapshot {
  language: Language;
  codes: Partial<Record<Language, string>>;
}

export type SaveStatus =
  | "saved"
  | "saving"
  /** Kept on this device, and tried again. */
  | "failed"
  /** Another tab or device has saved since. */
  | "outdated";

type Save = (
  snapshot: Snapshot & { basedOn: number | null },
) => Promise<{ status: "SAVED" | "OUTDATED"; version: number }>;

const PAUSE_MS = 1200;
/** The server refuses two saves within two seconds. */
const APART_MS = 2500;
const RETRY_MS = 6000;
/** Between two tries of somebody who waits for it. */
const SOON_MS = 800;

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** The time of a test is over. The page around it says so. */
const isRefused = (error: unknown) =>
  (error as { data?: { code?: string } } | null)?.data?.code === "FORBIDDEN";

/** Saves by itself: after a pause, one at a time, and again when it failed. */
export function createSaver({
  save,
  basedOn,
  onStatus,
}: {
  save: Save;
  basedOn: number | null;
  onStatus: (status: SaveStatus, version: number | null) => void;
}) {
  let version = basedOn;
  let next: Snapshot | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let savedAt = 0;
  let running: Promise<void> | null = null;
  let isStopped = false;

  const plan = (ms: number) => {
    clearTimeout(timer);
    const wait = Math.max(ms, savedAt + APART_MS - Date.now());
    timer = setTimeout(() => void flush(), wait);
  };

  async function send(snapshot: Snapshot) {
    onStatus("saving", version);
    try {
      const answer = await save({ ...snapshot, basedOn: version });
      savedAt = Date.now();
      if (answer.status === "OUTDATED") {
        next ??= snapshot;
        isStopped = true;
        return onStatus("outdated", answer.version);
      }
      version = answer.version;
      if (next) plan(PAUSE_MS);
      else onStatus("saved", version);
    } catch (error) {
      next ??= snapshot;
      if (isRefused(error)) {
        isStopped = true;
        return;
      }
      onStatus("failed", version);
      plan(RETRY_MS);
    }
  }

  function flush(): Promise<void> {
    clearTimeout(timer);
    if (running)
      return running.then(() => (next && !isStopped ? flush() : undefined));
    if (!next || isStopped) return Promise.resolve();
    const snapshot = next;
    next = null;
    running = send(snapshot).finally(() => (running = null));
    return running;
  }

  return {
    change(snapshot: Snapshot) {
      next = snapshot;
      if (!isStopped && !running) plan(PAUSE_MS);
    },
    /** At once, for leaving the page or handing in. */
    flush,
    /**
     * Waits until everything has arrived. False when it has not within this
     * time, or cannot any more.
     */
    async settle(withinMs = 8000): Promise<boolean> {
      const until = Date.now() + withinMs;
      for (;;) {
        const early = savedAt + APART_MS - Date.now();
        if (next && early > 0) await pause(early);
        await flush();
        if (!next && !running) return true;
        if (isStopped || Date.now() >= until) return false;
        await pause(SOON_MS);
      }
    },
    /** Goes on from another version: over it, or after loading it. */
    continueFrom(newer: number | null, snapshot: Snapshot | null) {
      version = newer;
      isStopped = false;
      next = snapshot;
      if (snapshot) plan(0);
      else onStatus("saved", version);
    },
    stop() {
      clearTimeout(timer);
      isStopped = true;
    },
  };
}
export type Saver = ReturnType<typeof createSaver>;
